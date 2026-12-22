from collections import defaultdict

from fastapi import APIRouter, HTTPException, status
from sqlalchemy import delete, func
from sqlmodel import select
from sqlmodel.ext.asyncio.session import AsyncSession

from app.api.deps import DB, CurrentUser, check_categories, load_categories
from app.api.exercises import is_favorite_of, visible_to
from app.models import Exercise, Routine, RoutineCategory, RoutineExercise, User
from app.schemas.exercises import ExerciseOut
from app.schemas.routines import RoutineExerciseOut, RoutineIn, RoutineOut
from app.schemas.types import PathId

router = APIRouter(prefix="/routines", tags=["routines"])

MAX_ROUTINES = 50


async def get_owned_routine(
    db: AsyncSession, routine_id: int, user_id: int, lock: bool = False
) -> Routine:
    query = select(Routine).where(Routine.id == routine_id, Routine.user_id == user_id)
    if lock:
        query = query.with_for_update()
    routine = (await db.exec(query)).first()
    if routine is None:
        raise HTTPException(status.HTTP_404_NOT_FOUND, "Routine not found")
    return routine


async def load_routines(db: AsyncSession, user_id: int, *filters) -> list[RoutineOut]:
    routines = (
        await db.exec(
            select(Routine)
            .where(Routine.user_id == user_id, *filters)
            .order_by(
                Routine.last_used_on.desc().nulls_last(), func.lower(Routine.name), Routine.id
            )
        )
    ).all()
    if not routines:
        return []
    ids = [routine.id for routine in routines]
    categories = await load_categories(db, RoutineCategory.routine_id, ids)
    rows = await db.exec(
        select(RoutineExercise, Exercise, is_favorite_of(user_id))
        .join(Exercise, Exercise.id == RoutineExercise.exercise_id)
        .where(RoutineExercise.routine_id.in_(ids))
        .order_by(RoutineExercise.position, RoutineExercise.id)
    )
    exercises = defaultdict(list)
    for item, exercise, is_favorite in rows:
        exercises[item.routine_id].append(
            RoutineExerciseOut(
                exercise=ExerciseOut.of(exercise, is_favorite), target_sets=item.target_sets
            )
        )
    return [
        RoutineOut(
            **routine.model_dump(include={"id", "name", "last_used_on"}),
            categories=categories[routine.id],
            exercises=exercises[routine.id],
        )
        for routine in routines
    ]


async def check_body(db: AsyncSession, body: RoutineIn, user_id: int) -> None:
    await check_categories(db, set(body.category_ids))
    exercise_ids = {item.exercise_id for item in body.exercises}
    visible = await db.exec(
        select(Exercise.id).where(Exercise.id.in_(exercise_ids), visible_to(user_id))
    )
    if set(visible) != exercise_ids:
        raise HTTPException(status.HTTP_404_NOT_FOUND, "Exercise not found")


async def save_plan(db: AsyncSession, routine: Routine, body: RoutineIn) -> RoutineOut:
    """Adds the categories and exercises, commits, and returns the result."""
    db.add_all(
        RoutineCategory(routine_id=routine.id, category_id=category_id)
        for category_id in set(body.category_ids)
    )
    db.add_all(
        RoutineExercise(routine_id=routine.id, position=position, **item.model_dump())
        for position, item in enumerate(body.exercises, 1)
    )
    await db.flush()
    [saved] = await load_routines(db, routine.user_id, Routine.id == routine.id)
    await db.commit()
    return saved


@router.get("")
async def list_routines(user: CurrentUser, db: DB) -> list[RoutineOut]:
    return await load_routines(db, user.id)


@router.post("", status_code=status.HTTP_201_CREATED)
async def create_routine(body: RoutineIn, user: CurrentUser, db: DB) -> RoutineOut:
    await check_body(db, body, user.id)
    # Creating locks the user row, so that concurrent requests cannot pass the limit together.
    # key_share leaves other inserts for this user unaffected.
    await db.exec(select(User.id).where(User.id == user.id).with_for_update(key_share=True))
    count = select(func.count()).select_from(Routine).where(Routine.user_id == user.id)
    if (await db.exec(count)).one() >= MAX_ROUTINES:
        raise HTTPException(
            status.HTTP_409_CONFLICT, f"You can have at most {MAX_ROUTINES} routines"
        )
    routine = Routine(user_id=user.id, name=body.name)
    db.add(routine)
    await db.flush()
    return await save_plan(db, routine, body)


@router.put("/{routine_id}")
async def replace_routine(
    routine_id: PathId, body: RoutineIn, user: CurrentUser, db: DB
) -> RoutineOut:
    routine = await get_owned_routine(db, routine_id, user.id, lock=True)
    await check_body(db, body, user.id)
    routine.name = body.name
    for link in (RoutineCategory, RoutineExercise):
        await db.exec(
            delete(link)
            .where(link.routine_id == routine_id)
            .execution_options(synchronize_session=False)
        )
    return await save_plan(db, routine, body)


@router.delete("/{routine_id}", status_code=status.HTTP_204_NO_CONTENT)
async def delete_routine(routine_id: PathId, user: CurrentUser, db: DB) -> None:
    await db.delete(await get_owned_routine(db, routine_id, user.id, lock=True))
    await db.commit()
