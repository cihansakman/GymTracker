import asyncio
from datetime import UTC, datetime, timedelta

import bcrypt
import jwt

from app.core.config import settings

BCRYPT_ROUNDS = 12
PASSWORD_MAX_BYTES = 72  # bcrypt's own limit


def _hash(password: str) -> str:
    return bcrypt.hashpw(password.encode(), bcrypt.gensalt(BCRYPT_ROUNDS)).decode()


# Checked when the email is unknown, so that login takes as long as a wrong password.
DUMMY_HASH = _hash("no such user")


def _verify(password: str, hashed: str) -> bool:
    raw = password.encode()
    try:
        matches = bcrypt.checkpw(raw[:PASSWORD_MAX_BYTES], hashed.encode())
    except ValueError:
        return False
    return matches and len(raw) <= PASSWORD_MAX_BYTES


async def hash_password(password: str) -> str:
    return await asyncio.to_thread(_hash, password)


async def verify_password(password: str, hashed: str | None) -> bool:
    """With hashed=None (unknown user) does the same work and returns False."""
    matches = await asyncio.to_thread(_verify, password, hashed or DUMMY_HASH)
    return matches and hashed is not None


def create_access_token(user_id: int, token_version: int) -> str:
    """Raising the user's token_version invalidates every token issued before."""
    now = datetime.now(UTC)
    expires = now + timedelta(minutes=settings.access_token_expire_minutes)
    return jwt.encode(
        {"sub": str(user_id), "ver": token_version, "iat": now, "exp": expires},
        settings.jwt_secret,
        algorithm=settings.jwt_algorithm,
    )


def read_access_token(token: str) -> tuple[int, int] | None:
    """The user id and token version, or None if the token is invalid or expired."""
    try:
        payload = jwt.decode(
            token,
            settings.jwt_secret,
            algorithms=[settings.jwt_algorithm],
            options={"require": ["sub", "exp"]},
        )
        return int(payload["sub"]), int(payload.get("ver", 0))
    except (jwt.InvalidTokenError, ValueError, TypeError):
        return None
