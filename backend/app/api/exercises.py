from collections.abc import Sequence
from typing import Annotated

from fastapi import APIRouter, HTTPException, Path, Query, status
from sqlalchemy import String, func, or_
from sqlmodel import select
from sqlmodel.ext.asyncio.session import AsyncSession

from app.api.deps import DB, CurrentUser, invalid
from app.models import Exercise, WorkoutCategory
from app.schemas.exercises import (
    CategoryOut,
    ExerciseDetailOut,
    ExerciseIn,
    ExerciseOut,
    ExercisePage,
)
from app.schemas.types import MAX_ID, Text

router = APIRouter(tags=["exercises"])

# Filtering by one of these also returns the exercises of the categories it covers.
CATEGORY_GROUPS = {
    "upper-body": ("upper-body", "chest", "back", "shoulders", "arms"),
    "lower-body": ("lower-body", "legs"),
}


def visible_to(user_id: int):
    return or_(Exercise.user_id.is_(None), Exercise.user_id == user_id)


async def get_visible_exercise(db: AsyncSession, exercise_id: int, user_id: int) -> Exercise:
    query = select(Exercise).where(Exercise.id == exercise_id, visible_to(user_id))
    exercise = (await db.exec(query)).first()
    if exercise is None:
        raise HTTPException(status.HTTP_404_NOT_FOUND, "Exercise not found")
    return exercise


async def in_category(db: AsyncSession, category_id: int) -> list:
    """Filters for one category or its group. Full Body covers everything, so it has none."""
    category = await db.get(WorkoutCategory, category_id)
    slug = category.slug if category else None
    if slug == "full-body":
        return []
    if slug in CATEGORY_GROUPS:
        group = select(WorkoutCategory.id).where(WorkoutCategory.slug.in_(CATEGORY_GROUPS[slug]))
        return [Exercise.category_id.in_(group)]
    return [Exercise.category_id == category_id]


@router.get("/categories", response_model=list[CategoryOut])
async def list_categories(user: CurrentUser, db: DB) -> Sequence[WorkoutCategory]:
    by_position = (WorkoutCategory.position, WorkoutCategory.id)
    return (await db.exec(select(WorkoutCategory).order_by(*by_position))).all()


@router.get("/exercises")
async def search_exercises(
    user: CurrentUser,
    db: DB,
    q: Annotated[Text, Query(max_length=160)] = "",
    category_id: Annotated[int | None, Query(ge=1, le=MAX_ID)] = None,
    equipment: Annotated[Text | None, Query(max_length=40)] = None,
    limit: Annotated[int, Query(ge=1, le=100)] = 50,
    offset: Annotated[int, Query(ge=0, le=MAX_ID)] = 0,
) -> ExercisePage:
    filters = [visible_to(user.id)]
    # Hyphens and spaces are dropped on both sides, so "pullup" and "pull-up" find "Pull Up".
    name = func.translate(Exercise.name, "- ", "", type_=String)
    words = q.replace("-", "").split()
    filters += [name.icontains(word, autoescape=True) for word in words]
    if category_id is not None:
        filters += await in_category(db, category_id)
    if equipment:
        filters.append(Exercise.equipment == equipment)

    total = (await db.exec(select(func.count()).select_from(Exercise).where(*filters))).one()
    exact = func.lower(name) == "".join(words).lower()
    items = await db.exec(
        select(Exercise)
        .where(*filters)
        .order_by(exact.desc(), Exercise.is_common.desc(), func.lower(Exercise.name), Exercise.id)
        .limit(limit)
        .offset(offset)
    )
    return ExercisePage(items=[ExerciseOut.model_validate(item) for item in items], total=total)


@router.get("/exercises/{exercise_id}", response_model=ExerciseDetailOut)
async def get_exercise(
    exercise_id: Annotated[int, Path(ge=1, le=MAX_ID)], user: CurrentUser, db: DB
) -> Exercise:
    return await get_visible_exercise(db, exercise_id, user.id)


@router.post("/exercises", response_model=ExerciseOut, status_code=status.HTTP_201_CREATED)
async def create_exercise(body: ExerciseIn, user: CurrentUser, db: DB) -> Exercise:
    if body.category_id is not None and await db.get(WorkoutCategory, body.category_id) is None:
        raise invalid(("body", "category_id"), "Unknown category")
    exercise = Exercise(user_id=user.id, **body.model_dump())
    db.add(exercise)
    await db.commit()
    return exercise
