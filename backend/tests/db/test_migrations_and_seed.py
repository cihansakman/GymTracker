"""Runs in its own Postgres schema, so no other table in the database is touched."""

import json
import os
import subprocess
import sys
from datetime import date
from pathlib import Path

import pytest
from sqlalchemy import make_url, text
from sqlalchemy.exc import IntegrityError
from sqlalchemy.ext.asyncio import create_async_engine
from sqlmodel import select
from sqlmodel.ext.asyncio.session import AsyncSession

from app.core.config import settings
from app.models import Exercise, SeedState, TrackingType, User, WorkoutCategory, WorkoutSession
from app.seed.seed import CATEGORIES, EXERCISES_FILE, is_seeded, seed
from app.start import is_migrated

BACKEND = Path(__file__).parents[2]
SCHEMA = "gt_db_tests"
URL = make_url(settings.database_url).update_query_dict({"options": f"-csearch_path={SCHEMA}"})
ROWS = json.loads(EXERCISES_FILE.read_text(encoding="utf-8"))


def alembic(*args: str) -> None:
    env = os.environ | {"DATABASE_URL": URL.render_as_string(hide_password=False)}
    run = subprocess.run(
        [sys.executable, "-m", "alembic", *args],
        cwd=BACKEND,
        env=env,
        check=False,
        capture_output=True,
        text=True,
    )
    assert run.returncode == 0, run.stdout + run.stderr


async def tables(engine) -> set[str]:
    async with engine.connect() as conn:
        result = await conn.execute(
            text("SELECT tablename FROM pg_tables WHERE schemaname = :s"), {"s": SCHEMA}
        )
        return set(result.scalars())


@pytest.fixture(scope="module")
async def engine():
    engine = create_async_engine(URL)
    async with engine.begin() as conn:
        await conn.execute(text(f"DROP SCHEMA IF EXISTS {SCHEMA} CASCADE"))
        await conn.execute(text(f"CREATE SCHEMA {SCHEMA}"))
    alembic("upgrade", "head")
    yield engine
    async with engine.begin() as conn:
        await conn.execute(text(f"DROP SCHEMA {SCHEMA} CASCADE"))
    await engine.dispose()


async def test_migration_roundtrip_matches_models(engine):
    assert "workout_sets" in await tables(engine)
    alembic("downgrade", "base")
    assert await tables(engine) == {"alembic_version"}
    alembic("upgrade", "head")
    alembic("check")


async def test_sessions_get_the_current_phase_from_its_start_on(engine):
    alembic("downgrade", "0006")
    async with engine.begin() as conn:
        await conn.execute(
            text(
                """
                WITH new AS (
                    INSERT INTO users (email, hashed_password, name, is_admin, phase,
                                       phase_started_on, created_at)
                    VALUES ('p@example.com', 'x', 'P', false, 'cut', '2026-03-01', now())
                    RETURNING id
                )
                INSERT INTO workout_sessions (user_id, date, started_at, ended_at)
                SELECT id, day::date, now(), now() FROM new,
                    unnest(ARRAY['2026-02-28', '2026-03-01']) AS day
                """
            )
        )
    alembic("upgrade", "head")
    async with engine.begin() as conn:
        rows = await conn.execute(text("SELECT phase FROM workout_sessions ORDER BY date"))
        assert list(rows.scalars()) == [None, "cut"]
        await conn.execute(text("DELETE FROM workout_sessions"))
        await conn.execute(text("DELETE FROM users"))


async def test_seed_is_idempotent_and_leaves_user_rows_alone(engine):
    async def ids(session, key, model):
        return dict((await session.exec(select(key, model.id))).all())

    async with AsyncSession(engine, expire_on_commit=False) as session:
        await seed(session)
        categories = await ids(session, WorkoutCategory.slug, WorkoutCategory)
        exercises = await ids(session, Exercise.source_id, Exercise)
        assert len(categories) == len(CATEGORIES)
        assert exercises.keys() == {row["source_id"] for row in ROWS}

        user = User(email="a@example.com", hashed_password="x", name="A")
        session.add(user)
        await session.flush()
        own = Exercise(name="Mine", user_id=user.id, tracking_type="duration")
        # Worst case: a user's row holding a seed key.
        taken = (await session.exec(select(Exercise).where(Exercise.source_id == "Plank"))).one()
        taken.user_id, taken.name = user.id, "My plank"
        edited = (await session.exec(select(Exercise).where(Exercise.source_id == "Pushups"))).one()
        edited.name = "Outdated"
        session.add_all([own, taken, edited])
        await session.commit()

        await seed(session)
        assert await ids(session, WorkoutCategory.slug, WorkoutCategory) == categories
        after = await ids(session, Exercise.source_id, Exercise)
        assert after.pop(None) == own.id
        assert after == exercises
        for row in (own, taken, edited):
            await session.refresh(row)
        assert (own.name, taken.name, edited.name) == ("Mine", "My plank", "Push-Up")


async def test_start_skips_what_is_already_done(engine):
    async with AsyncSession(engine) as session:
        assert await is_migrated(session)
        await seed(session)
        assert await is_seeded(session)
        (await session.get(SeedState, 1)).fingerprint = "older data"
        await session.flush()
        assert not await is_seeded(session)
        await session.exec(text("UPDATE alembic_version SET version_num = '0001'"))
        assert not await is_migrated(session)
        await session.exec(text("DROP TABLE alembic_version"))
        assert not await is_migrated(session)
        await session.rollback()


async def test_only_one_open_session_per_user(engine):
    async with AsyncSession(engine) as session:
        user = User(email="b@example.com", hashed_password="x", name="B")
        session.add(user)
        await session.flush()
        session.add(WorkoutSession(user_id=user.id, date=date(2026, 1, 1)))
        await session.flush()
        session.add(WorkoutSession(user_id=user.id, date=date(2026, 1, 2)))
        with pytest.raises(IntegrityError):
            await session.flush()


def test_seed_file_is_valid():
    slugs = {slug for slug, *_ in CATEGORIES}
    for row in ROWS:
        assert row["category"] in slugs
        assert row["tracking_type"] in set(TrackingType)
        assert row["primary_muscles"] and row["instructions"]
        assert len(row["name"]) <= 160 and len(row["source_id"]) <= 160
    assert 60 <= sum(row["is_common"] for row in ROWS) <= 100


@pytest.mark.parametrize(
    ("source_id", "tracking", "category"),
    [
        ("Barbell_Bench_Press_-_Medium_Grip", "weight_reps", "chest"),
        ("Pullups", "bodyweight_reps", "back"),
        ("Plank", "duration", "core"),
        ("Farmers_Walk", "duration", "full-body"),
        ("Rowing_Stationary", "distance_duration", "cardio"),
        ("Butterfly", "weight_reps", "chest"),
        ("Hamstring_Stretch", "duration", "legs"),
        ("gt-kettlebell-swing", "weight_reps", "full-body"),
    ],
)
def test_classification(source_id, tracking, category):
    row = next(row for row in ROWS if row["source_id"] == source_id)
    assert (row["tracking_type"], row["category"]) == (tracking, category)
