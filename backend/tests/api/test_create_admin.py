import asyncio
import os
import sys
from pathlib import Path

from sqlmodel import select

from app.core.config import settings
from app.core.db import SessionLocal
from app.models import User

BACKEND = Path(__file__).parents[2]


async def run(email: str, name: str, password: str) -> tuple[int, str]:
    process = await asyncio.create_subprocess_exec(
        sys.executable, "-m", "scripts.create_admin", email, name,
        cwd=BACKEND,
        env=os.environ | {"DATABASE_URL": settings.database_url},
        stdin=asyncio.subprocess.PIPE,
        stdout=asyncio.subprocess.PIPE,
        stderr=asyncio.subprocess.STDOUT,
    )  # fmt: skip
    output, _ = await process.communicate(f"{password}\n".encode())
    return process.returncode, output.decode()


async def test_create_admin(client):
    code, output = await run("Boss@Example.com", "Boss", "first password")
    assert code == 0, output
    refused, invalid = await asyncio.gather(
        run("boss@example.com", "Other", "other password"),
        run("new@example.com", "New", "short"),
    )
    assert refused[0] == 1 and "already registered" in refused[1]
    assert invalid[0] == 1 and "password" in invalid[1]
    async with SessionLocal() as db:
        user = (await db.exec(select(User))).one()
    assert (user.email, user.name, user.is_admin) == ("boss@example.com", "Boss", True)
    login = {"email": "boss@example.com", "password": "first password"}
    assert (await client.post("/auth/login", json=login)).status_code == 200
