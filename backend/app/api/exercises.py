from collections.abc import Sequence
from typing import Annotated

from fastapi import APIRouter, HTTPException, Query, status
from sqlalchemy import String, delete, exists, func, or_
from sqlalchemy.dialects.postgresql import insert
from sqlmodel import select
from sqlmodel.ext.asyncio.session import AsyncSession

from app.api.deps import DB, CurrentUser, invalid
from app.models import Exercise, FavoriteExercise, WorkoutCategory
from app.schemas.exercises import (
    CategoryOut,
    ExerciseDetailOut,
    ExerciseIn,
    ExerciseOut,
    ExercisePage,
)
from app.schemas.types import MAX_ID, PathId, Text

router = APIRouter(tags=["exercises"])

# Filtering by one of these also returns the exercises of the categories it covers.
CATEGORY_GROUPS = {
    "upper-body": ("upper-body", "chest", "back", "shoulders", "arms"),
    "lower-body": ("lower-body", "legs"),
}


def visible_to(user_id: int):
    return or_(Exercise.user_id.is_(None), Exercise.user_id == user_id)


def is_favorite_of(user_id: int):
    """A column for queries on Exercise: whether this user marked it."""
    return exists().where(
        FavoriteExercise.exercise_id == Exercise.id, FavoriteExercise.user_id == user_id
    )


async def get_visible_exercise(
    db: AsyncSession, exercise_id: int, user_id: int
) -> tuple[Exercise, bool]:
    """The exercise, and whether it is a favourite of the user."""
    query = select(Exercise, is_favorite_of(user_id)).where(
        Exercise.id == exercise_id, visible_to(user_id)
    )
    row = (await db.exec(query)).first()
    if row is None:
        raise HTTPException(status.HTTP_404_NOT_FOUND, "Exercise not found")
    return row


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
    favorites: bool = False,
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
    is_favorite = is_favorite_of(user.id)
    if favorites:
        filters.append(is_favorite)

    total = (await db.exec(select(func.count()).select_from(Exercise).where(*filters))).one()
    exact = func.lower(name) == "".join(words).lower()
    rows = await db.exec(
        select(Exercise, is_favorite)
        .where(*filters)
        .order_by(
            exact.desc(),
            is_favorite.desc(),
            Exercise.is_common.desc(),
            func.lower(Exercise.name),
            Exercise.id,
        )
        .limit(limit)
        .offset(offset)
    )
    return ExercisePage(items=[ExerciseOut.of(*row) for row in rows], total=total)


@router.get("/exercises/{exercise_id}")
async def get_exercise(exercise_id: PathId, user: CurrentUser, db: DB) -> ExerciseDetailOut:
    return ExerciseDetailOut.of(*await get_visible_exercise(db, exercise_id, user.id))


@router.put("/exercises/{exercise_id}/favorite", status_code=status.HTTP_204_NO_CONTENT)
async def add_favorite(exercise_id: PathId, user: CurrentUser, db: DB) -> None:
    await get_visible_exercise(db, exercise_id, user.id)
    favorite = insert(FavoriteExercise).values(user_id=user.id, exercise_id=exercise_id)
    await db.exec(favorite.on_conflict_do_nothing())
    await db.commit()


@router.delete("/exercises/{exercise_id}/favorite", status_code=status.HTTP_204_NO_CONTENT)
async def remove_favorite(exercise_id: PathId, user: CurrentUser, db: DB) -> None:
    await db.exec(
        delete(FavoriteExercise).where(
            FavoriteExercise.user_id == user.id, FavoriteExercise.exercise_id == exercise_id
        )
    )
    await db.commit()


@router.post("/exercises", status_code=status.HTTP_201_CREATED)
async def create_exercise(body: ExerciseIn, user: CurrentUser, db: DB) -> ExerciseOut:
    if body.category_id is not None and await db.get(WorkoutCategory, body.category_id) is None:
        raise invalid(("body", "category_id"), "Unknown category")
    exercise = Exercise(user_id=user.id, **body.model_dump())
    db.add(exercise)
    await db.commit()
    return ExerciseOut.of(exercise, is_favorite=False)
