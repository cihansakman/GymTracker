"""Start the server: python -m app.start

Free hosting stops the app when nobody uses it, and whoever opens it next waits for this. So the
migrations and the default data are only touched when they changed, and everything shares one process.
"""

import asyncio
import os
import subprocess
from pathlib import Path

import uvicorn
from sqlalchemy import text
from sqlmodel.ext.asyncio.session import AsyncSession

from app.core.db import SessionLocal, engine
from app.seed.seed import is_seeded, seed

VERSIONS = Path(__file__).parents[1] / "alembic" / "versions"


def latest_revision() -> str:
    """From the file names (0006_seed_state.py), as loading Alembic takes seconds on a small server."""
    return max(path.name for path in VERSIONS.glob("[0-9]*_*.py")).split("_")[0]


async def is_migrated(session: AsyncSession) -> bool:
    found = await session.scalar(text("SELECT to_regclass('alembic_version')"))
    if found is None:
        return False
    current = await session.scalar(text("SELECT version_num FROM alembic_version"))
    return current == latest_revision()


async def prepare() -> None:
    async with SessionLocal() as session:
        migrated = await is_migrated(session)
    if not migrated:
        await asyncio.to_thread(subprocess.run, ["alembic", "upgrade", "head"], check=True)
    async with SessionLocal() as session:
        if not await is_seeded(session):
            await seed(session)
    # The server runs in its own event loop and needs its own connections.
    await engine.dispose()


if __name__ == "__main__":
    asyncio.run(prepare())
    uvicorn.run("app.main:app", host="0.0.0.0", port=int(os.environ.get("PORT") or 8000))
