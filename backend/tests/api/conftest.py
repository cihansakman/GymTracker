"""API tests run against a real Postgres, in a database whose name ends in _test.

DATABASE_URL must be set, for example:
postgresql+psycopg://gymtracker:PASSWORD@localhost:25432/gymtracker_test
"""

import os

os.environ.setdefault("JWT_SECRET", "test-secret-that-is-at-least-32-bytes-long")

from dataclasses import dataclass
from datetime import UTC, datetime, time, timedelta
from datetime import date as Date

import pytest
from httpx import ASGITransport, AsyncClient
from sqlalchemy import make_url, text
from sqlmodel import SQLModel

from app.api.deps import limiter
from app.core import security
from app.core.config import settings
from app.core.db import SessionLocal, engine
from app.main import app
from app.models import (
    Exercise,
    SessionExercise,
    User,
    WorkoutCategory,
    WorkoutSession,
    WorkoutSet,
    utcnow,
)

PASSWORD = "correct horse"
TABLES = ", ".join(table.name for table in SQLModel.metadata.sorted_tables)


@dataclass
class Account:
    id: int
    email: str
    headers: dict[str, str]


@pytest.fixture(scope="session", autouse=True)
async def tables():
    if not (make_url(settings.database_url).database or "").endswith("_test"):
        pytest.exit("API tests only run on a database whose name ends in _test", returncode=2)
    security.BCRYPT_ROUNDS = 4
    security.DUMMY_HASH = security._hash("no such user")
    async with engine.begin() as connection:
        await connection.run_sync(SQLModel.metadata.drop_all)
        await connection.run_sync(SQLModel.metadata.create_all)
    yield
    await engine.dispose()


@pytest.fixture(autouse=True)
async def fresh(tables):
    limiter.reset()
    async with engine.begin() as connection:
        await connection.execute(text(f"TRUNCATE {TABLES} RESTART IDENTITY CASCADE"))


@pytest.fixture
async def client():
    transport = ASGITransport(app=app)
    async with AsyncClient(transport=transport, base_url="http://test/api") as http:
        yield http


async def make_user(email: str, is_admin: bool = False, **profile) -> Account:
    async with SessionLocal() as db:
        user = User(
            email=email,
            name=email.split("@")[0],
            hashed_password=security._hash(PASSWORD),
            is_admin=is_admin,
            **profile,
        )
        db.add(user)
        await db.commit()
    token = security.create_access_token(user.id, user.token_version)
    return Account(user.id, email, {"Authorization": f"Bearer {token}"})


async def log_sessions(user_id: int, history: list[tuple[Date, dict[int, list[dict]]]]) -> None:
    """Saves ended sessions of one hour: (date, {exercise id: sets}), in one go."""
    async with SessionLocal() as db:
        sessions = [
            WorkoutSession(
                user_id=user_id,
                date=day,
                started_at=(start := datetime.combine(day, time(10), UTC)),
                ended_at=start + timedelta(hours=1),
            )
            for day, _ in history
        ]
        db.add_all(sessions)
        await db.flush()
        entries = [
            (SessionExercise(session_id=session.id, exercise_id=exercise, position=n), sets)
            for session, (_, exercises) in zip(sessions, history, strict=True)
            for n, (exercise, sets) in enumerate(exercises.items(), 1)
        ]
        db.add_all(entry for entry, _ in entries)
        await db.flush()
        db.add_all(
            WorkoutSet(session_exercise_id=entry.id, set_number=n, **values)
            for entry, sets in entries
            for n, values in enumerate(sets, 1)
        )
        await db.commit()


@pytest.fixture
async def admin() -> Account:
    return await make_user("admin@example.com", is_admin=True)


@pytest.fixture
async def alice() -> Account:
    return await make_user("alice@example.com")


@pytest.fixture
async def bob() -> Account:
    return await make_user("bob@example.com")


@pytest.fixture
async def categories() -> dict[str, int]:
    """Ids by slug. Inserted out of display order on purpose."""
    async with SessionLocal() as db:
        rows = [
            WorkoutCategory(slug="back", name="Back", color_hex="#222222", position=2),
            WorkoutCategory(slug="chest", name="Chest", color_hex="#111111", position=1),
            WorkoutCategory(slug="legs", name="Legs", color_hex="#333333", position=3),
        ]
        db.add_all(rows)
        await db.commit()
        return {row.slug: row.id for row in rows}


@pytest.fixture
async def exercises(categories) -> dict[str, int]:
    """Ids by name."""
    async with SessionLocal() as db:
        rows = [
            Exercise(
                name="Barbell Bench Press",
                category_id=categories["chest"],
                tracking_type="weight_reps",
                equipment="barbell",
                primary_muscles=["chest"],
                secondary_muscles=["triceps"],
                instructions=["Lie down.", "Press."],
                is_common=True,
            ),
            Exercise(
                name="Alternate Bench Press 100%",
                category_id=categories["chest"],
                tracking_type="weight_reps",
                equipment="dumbbell",
            ),
            Exercise(
                name="Pull Up",
                category_id=categories["back"],
                tracking_type="bodyweight_reps",
                is_common=True,
            ),
            Exercise(name="Plank", tracking_type="duration"),
            Exercise(name="Running", tracking_type="distance_duration"),
        ]
        db.add_all(rows)
        await db.commit()
        return {row.name: row.id for row in rows}


@pytest.fixture
def start(client, categories):
    """Starts a session for an account and returns its JSON."""

    async def _start(account: Account, *slugs: str, **fields) -> dict:
        body = {
            "date": utcnow().date().isoformat(),
            "category_ids": [categories[slug] for slug in slugs or ("chest",)],
            **fields,
        }
        response = await client.post("/sessions", json=body, headers=account.headers)
        assert response.status_code == 201, response.text
        return response.json()

    return _start


@pytest.fixture
def add(client, exercises):
    """Adds an exercise by name to a session and returns the path of the new entry."""

    async def _add(account: Account, session_id: int, name: str = "Barbell Bench Press") -> str:
        path = f"/sessions/{session_id}/exercises"
        body = {"exercise_id": exercises[name]}
        response = await client.post(path, json=body, headers=account.headers)
        assert response.status_code == 201, response.text
        return f"{path}/{response.json()['id']}"

    return _add
