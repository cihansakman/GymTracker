"""Load the default categories and exercise library. Safe to run on every start.

python -m app.seed.seed
"""

import asyncio
import hashlib
import json
from pathlib import Path

from sqlalchemy.dialects.postgresql import insert
from sqlmodel import select
from sqlmodel.ext.asyncio.session import AsyncSession

from app.core.db import SessionLocal, engine
from app.models import Exercise, SeedState, WorkoutCategory

EXERCISES_FILE = Path(__file__).with_name("exercises.json")
BATCH = 200

# slug, name, colour; list order is display order
CATEGORIES = [
    ("full-body", "Full Body", "#B29EF6"),
    ("upper-body", "Upper Body", "#4B92D3"),
    ("lower-body", "Lower Body", "#A4AD41"),
    ("chest", "Chest", "#EE9990"),
    ("back", "Back", "#5AC2C0"),
    ("shoulders", "Shoulders", "#FED067"),
    ("arms", "Arms", "#C16B9A"),
    ("legs", "Legs", "#C37626"),
    ("core", "Core", "#A6E5B4"),
    ("cardio", "Cardio", "#F0C2F0"),
]


async def upsert(
    session: AsyncSession, model: type, key: str, rows: list[dict], where=None
) -> None:
    """Insert rows, or update the ones whose key exists. Existing rows keep their id."""
    table = model.__table__
    for start in range(0, len(rows), BATCH):
        batch = rows[start : start + BATCH]
        stmt = insert(table).values(batch)
        await session.exec(
            stmt.on_conflict_do_update(
                index_elements=[key],
                set_={col: stmt.excluded[col] for col in batch[0] if col != key},
                where=where,
            )
        )


def fingerprint() -> str:
    """Changes whenever the default data or this file does."""
    return hashlib.sha256(EXERCISES_FILE.read_bytes() + Path(__file__).read_bytes()).hexdigest()


async def is_seeded(session: AsyncSession) -> bool:
    state = await session.get(SeedState, 1)
    return state is not None and state.fingerprint == fingerprint()


async def seed(session: AsyncSession) -> None:
    categories = [
        {"slug": slug, "name": name, "color_hex": color, "position": position}
        for position, (slug, name, color) in enumerate(CATEGORIES)
    ]
    await upsert(session, WorkoutCategory, "slug", categories)
    result = await session.exec(select(WorkoutCategory.slug, WorkoutCategory.id))
    category_ids = dict(result.all())

    exercises = json.loads(EXERCISES_FILE.read_text(encoding="utf-8"))
    for row in exercises:
        row["category_id"] = category_ids[row.pop("category")]
    # Only global rows are ever updated, never a user's own exercise.
    await upsert(session, Exercise, "source_id", exercises, where=Exercise.user_id.is_(None))
    await session.merge(SeedState(id=1, fingerprint=fingerprint()))
    await session.commit()
    print(f"Seeded {len(categories)} categories and {len(exercises)} exercises")


async def main() -> None:
    async with SessionLocal() as session:
        await seed(session)
    await engine.dispose()


if __name__ == "__main__":
    asyncio.run(main())
