"""Load the default categories and exercise library. Safe to run on every start.

python -m app.seed.seed
"""

import asyncio
import json
from pathlib import Path

from sqlalchemy.dialects.postgresql import insert
from sqlmodel import select
from sqlmodel.ext.asyncio.session import AsyncSession

from app.core.db import SessionLocal, engine
from app.models import Exercise, WorkoutCategory

EXERCISES_FILE = Path(__file__).with_name("exercises.json")
BATCH = 200

# slug, name, colour; list order is display order
CATEGORIES = [
    ("full-body", "Full Body", "#BA88F7"),
    ("upper-body", "Upper Body", "#5E8FBA"),
    ("lower-body", "Lower Body", "#9CB533"),
    ("chest", "Chest", "#F59C88"),
    ("back", "Back", "#5FC6BE"),
    ("shoulders", "Shoulders", "#F2C935"),
    ("arms", "Arms", "#CF5D8A"),
    ("legs", "Legs", "#C47600"),
    ("core", "Core", "#84E5A0"),
    ("cardio", "Cardio", "#EDB9F2"),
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
    await session.commit()
    print(f"Seeded {len(categories)} categories and {len(exercises)} exercises")


async def main() -> None:
    async with SessionLocal() as session:
        await seed(session)
    await engine.dispose()


if __name__ == "__main__":
    asyncio.run(main())
