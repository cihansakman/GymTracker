"""Create an admin account. Run from the backend folder:

    python -m scripts.create_admin you@example.com "Your Name"

The password is asked for, or read from the first line of stdin when piped.
"""

import argparse
import asyncio
import getpass
import sys

from pydantic import ValidationError
from sqlalchemy.exc import IntegrityError

from app.core.db import SessionLocal, engine
from app.core.security import hash_password
from app.models import User
from app.schemas.auth import NewUser


def read_password() -> str:
    if not sys.stdin.isatty():
        return sys.stdin.readline().rstrip("\r\n")
    password = getpass.getpass("Password: ")
    if getpass.getpass("Repeat password: ") != password:
        sys.exit("The passwords do not match.")
    return password


async def create_admin(new: NewUser) -> None:
    try:
        async with SessionLocal() as db:
            db.add(
                User(
                    email=new.email,
                    name=new.name,
                    hashed_password=await hash_password(new.password),
                    is_admin=True,
                )
            )
            await db.commit()
    except IntegrityError:
        sys.exit(f"{new.email} is already registered.")
    finally:
        await engine.dispose()


def main() -> None:
    parser = argparse.ArgumentParser(description="Create an admin account.")
    parser.add_argument("email")
    parser.add_argument("name")
    args = parser.parse_args()
    try:
        new = NewUser(email=args.email, name=args.name, password=read_password())
    except ValidationError as error:
        sys.exit("\n".join(f"{e['loc'][0]}: {e['msg']}" for e in error.errors()))
    asyncio.run(create_admin(new))
    print(f"Admin {new.email} created.")


if __name__ == "__main__":
    main()
