from collections import defaultdict
from collections.abc import Collection
from datetime import date as Date
from typing import Annotated

from fastapi import Depends, HTTPException, status
from fastapi.exceptions import RequestValidationError
from fastapi.security import HTTPAuthorizationCredentials, HTTPBearer
from slowapi import Limiter
from slowapi.util import get_remote_address
from sqlalchemy.orm import InstrumentedAttribute
from sqlmodel import select
from sqlmodel.ext.asyncio.session import AsyncSession

from app.core.db import get_session
from app.core.security import read_access_token
from app.models import User, WorkoutCategory, utcnow
from app.schemas.exercises import CategoryOut

DB = Annotated[AsyncSession, Depends(get_session)]

_bearer = HTTPBearer(auto_error=False)


async def get_current_user(
    db: DB, credentials: Annotated[HTTPAuthorizationCredentials | None, Depends(_bearer)]
) -> User:
    claims = read_access_token(credentials.credentials) if credentials else None
    user = await db.get(User, claims[0]) if claims else None
    if user is None or user.token_version != claims[1]:
        raise HTTPException(
            status.HTTP_401_UNAUTHORIZED,
            "Not authenticated",
            headers={"WWW-Authenticate": "Bearer"},
        )
    return user


CurrentUser = Annotated[User, Depends(get_current_user)]


async def get_admin(user: CurrentUser) -> User:
    if not user.is_admin:
        raise HTTPException(status.HTTP_403_FORBIDDEN, "Admin only")
    return user


AdminUser = Annotated[User, Depends(get_admin)]


# Uses request.client.host, which uvicorn takes from the X-Forwarded-For header set by nginx.
limiter = Limiter(key_func=get_remote_address)


def invalid(loc: tuple[str, ...], message: str) -> RequestValidationError:
    """A 422 in the same list form as FastAPI's own."""
    return RequestValidationError([{"type": "value_error", "loc": loc, "msg": message}])


def check_near_today(day: Date, loc: tuple[str, ...]) -> None:
    """The user's local date can differ from the server's UTC date by a day."""
    if abs((day - utcnow().date()).days) > 1:
        raise invalid(loc, "Must be today")


async def check_categories(db: AsyncSession, category_ids: set[int]) -> None:
    found = await db.exec(select(WorkoutCategory.id).where(WorkoutCategory.id.in_(category_ids)))
    if set(found) != category_ids:
        raise invalid(("body", "category_ids"), "Unknown category")


async def load_categories(
    db: AsyncSession, owner: InstrumentedAttribute, owner_ids: Collection[int]
) -> dict[int, list[CategoryOut]]:
    """Categories per owner id, where owner is a column such as RoutineCategory.routine_id."""
    link = owner.class_
    rows = await db.exec(
        select(owner, WorkoutCategory)
        .join(WorkoutCategory, WorkoutCategory.id == link.category_id)
        .where(owner.in_(owner_ids))
        .order_by(WorkoutCategory.position, WorkoutCategory.id)
    )
    categories = defaultdict(list)
    for owner_id, category in rows:
        categories[owner_id].append(CategoryOut.model_validate(category))
    return categories
