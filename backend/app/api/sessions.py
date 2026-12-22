"""Workout sessions with their exercises and sets.

Every write locks the session row first (get_owned with lock=True). That serialises changes
to one session, which keeps positions and set numbers consistent under concurrent requests.
"""

from collections import defaultdict
from datetime import date as Date
from datetime import timedelta
from typing import Annotated

from fastapi import APIRouter, Depends, HTTPException, Path, Query, status
from sqlalchemy import delete, func, update
from sqlalchemy.exc import IntegrityError
from sqlmodel import select
from sqlmodel.ext.asyncio.session import AsyncSession

from app.api.deps import DB, CurrentUser, check_categories, invalid
from app.api.exercises import get_visible_exercise
from app.core.config import settings
from app.models import (
    Exercise,
    SessionExercise,
    TrackingType,
    WorkoutCategory,
    WorkoutSession,
    WorkoutSessionCategory,
    WorkoutSet,
    utcnow,
)
from app.schemas.exercises import CategoryOut, ExerciseOut
from app.schemas.sessions import (
    SessionExerciseIn,
    SessionExerciseOut,
    SessionIn,
    SessionOut,
    SessionPatch,
    SessionSummaryOut,
    SetIn,
    SetOut,
)
from app.schemas.types import MAX_ID

MAX_LENGTH = timedelta(minutes=settings.session_max_minutes)
MAX_RANGE_DAYS = 62
NO_SYNC = {"synchronize_session": False}

# tracking type -> (required fields, optional fields)
SET_FIELDS = {
    TrackingType.weight_reps: ({"weight_kg", "reps"}, set()),
    TrackingType.bodyweight_reps: ({"reps"}, {"weight_kg"}),
    TrackingType.duration: ({"duration_s"}, {"weight_kg"}),
    TrackingType.distance_duration: ({"duration_s"}, {"distance_m"}),
}


async def end_overdue_sessions(user: CurrentUser, db: DB) -> None:
    """Runs before every session route. Committed on its own, so it holds if the route fails."""
    await db.exec(
        update(WorkoutSession)
        .where(
            WorkoutSession.user_id == user.id,
            WorkoutSession.ended_at.is_(None),
            WorkoutSession.started_at <= utcnow() - MAX_LENGTH,
        )
        .values(ended_at=WorkoutSession.started_at + MAX_LENGTH)
        .execution_options(**NO_SYNC)
    )
    await db.commit()


router = APIRouter(
    prefix="/sessions", tags=["sessions"], dependencies=[Depends(end_overdue_sessions)]
)

PathId = Annotated[int, Path(ge=1, le=MAX_ID)]


async def get_owned(
    db: AsyncSession, session_id: int, user_id: int, lock: bool = False
) -> WorkoutSession:
    query = select(WorkoutSession).where(
        WorkoutSession.id == session_id, WorkoutSession.user_id == user_id
    )
    if lock:
        query = query.with_for_update()
    workout = (await db.exec(query)).first()
    if workout is None:
        raise HTTPException(status.HTTP_404_NOT_FOUND, "Session not found")
    return workout


async def get_entry(
    db: AsyncSession, session_id: int, entry_id: int
) -> tuple[SessionExercise, Exercise]:
    query = (
        select(SessionExercise, Exercise)
        .join(Exercise, Exercise.id == SessionExercise.exercise_id)
        .where(SessionExercise.id == entry_id, SessionExercise.session_id == session_id)
    )
    row = (await db.exec(query)).first()
    if row is None:
        raise HTTPException(status.HTTP_404_NOT_FOUND, "Exercise not found in this session")
    return row


async def get_set(db: AsyncSession, entry_id: int, set_id: int) -> WorkoutSet:
    query = select(WorkoutSet).where(
        WorkoutSet.id == set_id, WorkoutSet.session_exercise_id == entry_id
    )
    workout_set = (await db.exec(query)).first()
    if workout_set is None:
        raise HTTPException(status.HTTP_404_NOT_FOUND, "Set not found")
    return workout_set


def check_set(body: SetIn, tracking_type: str) -> None:
    required, optional = SET_FIELDS[TrackingType(tracking_type)]
    for field in ("weight_kg", "reps", "duration_s", "distance_m"):
        value = getattr(body, field)
        if value is None and field in required:
            raise invalid(("body", field), "Required for this exercise")
        if value is not None and field not in required | optional:
            raise invalid(("body", field), "Not used for this exercise")
    if (
        body.weight_kg is not None
        and body.weight_kg < 0
        and tracking_type != TrackingType.bodyweight_reps
    ):
        raise invalid(("body", "weight_kg"), "Must not be negative for this exercise")


async def load_categories(db: AsyncSession, session_ids: list[int]) -> dict[int, list[CategoryOut]]:
    rows = await db.exec(
        select(WorkoutSessionCategory.session_id, WorkoutCategory)
        .join(WorkoutCategory, WorkoutCategory.id == WorkoutSessionCategory.category_id)
        .where(WorkoutSessionCategory.session_id.in_(session_ids))
        .order_by(WorkoutCategory.position, WorkoutCategory.id)
    )
    categories = defaultdict(list)
    for session_id, category in rows:
        categories[session_id].append(CategoryOut.model_validate(category))
    return categories


async def load_detail(db: AsyncSession, workout: WorkoutSession) -> SessionOut:
    categories = await load_categories(db, [workout.id])
    entries = (
        await db.exec(
            select(SessionExercise, Exercise)
            .join(Exercise, Exercise.id == SessionExercise.exercise_id)
            .where(SessionExercise.session_id == workout.id)
            .order_by(SessionExercise.position, SessionExercise.id)
        )
    ).all()
    sets = defaultdict(list)
    if entries:
        rows = await db.exec(
            select(WorkoutSet)
            .where(WorkoutSet.session_exercise_id.in_([entry.id for entry, _ in entries]))
            .order_by(WorkoutSet.set_number)
        )
        for row in rows:
            sets[row.session_exercise_id].append(SetOut.model_validate(row))
    return SessionOut(
        **workout.model_dump(exclude={"user_id"}),
        auto_end_at=workout.started_at + MAX_LENGTH,
        categories=categories[workout.id],
        exercises=[
            SessionExerciseOut(
                id=entry.id,
                position=entry.position,
                exercise=ExerciseOut.model_validate(exercise),
                sets=sets[entry.id],
            )
            for entry, exercise in entries
        ],
    )


def add_categories(db: AsyncSession, session_id: int, category_ids: set[int]) -> None:
    db.add_all(
        WorkoutSessionCategory(session_id=session_id, category_id=category_id)
        for category_id in category_ids
    )


@router.post("", status_code=status.HTTP_201_CREATED)
async def start_session(body: SessionIn, user: CurrentUser, db: DB) -> SessionOut:
    if abs((body.date - utcnow().date()).days) > 1:
        raise invalid(("body", "date"), "Must be today")
    category_ids = set(body.category_ids)
    await check_categories(db, category_ids)
    workout = WorkoutSession(user_id=user.id, date=body.date, mood=body.mood)
    db.add(workout)
    try:
        await db.flush()
    except IntegrityError as error:
        # The partial unique index allows one open session per user, also in a race.
        if error.orig.diag.constraint_name != "uq_workout_sessions_one_open":
            raise
        raise HTTPException(status.HTTP_409_CONFLICT, "A session is already open") from error
    add_categories(db, workout.id, category_ids)
    await db.commit()
    return await load_detail(db, workout)


@router.get("/active")
async def get_active_session(user: CurrentUser, db: DB) -> SessionOut | None:
    query = select(WorkoutSession).where(
        WorkoutSession.user_id == user.id, WorkoutSession.ended_at.is_(None)
    )
    workout = (await db.exec(query)).first()
    return await load_detail(db, workout) if workout else None


@router.get("")
async def list_sessions(
    user: CurrentUser,
    db: DB,
    start: Annotated[Date, Query(alias="from")],
    end: Annotated[Date, Query(alias="to")],
) -> list[SessionSummaryOut]:
    if not 0 <= (end - start).days < MAX_RANGE_DAYS:
        raise invalid(("query", "to"), f"The range must be 1 to {MAX_RANGE_DAYS} days")
    workouts = (
        await db.exec(
            select(WorkoutSession)
            .where(WorkoutSession.user_id == user.id, WorkoutSession.date.between(start, end))
            .order_by(WorkoutSession.date, WorkoutSession.started_at)
        )
    ).all()
    if not workouts:
        return []
    ids = [workout.id for workout in workouts]
    categories = await load_categories(db, ids)
    rows = await db.exec(
        select(
            SessionExercise.session_id,
            func.count(SessionExercise.id.distinct()),
            func.count(WorkoutSet.id),
        )
        .join(WorkoutSet, WorkoutSet.session_exercise_id == SessionExercise.id, isouter=True)
        .where(SessionExercise.session_id.in_(ids))
        .group_by(SessionExercise.session_id)
    )
    counts = {session_id: (exercises, sets) for session_id, exercises, sets in rows}
    summaries = []
    for workout in workouts:
        exercise_count, set_count = counts.get(workout.id, (0, 0))
        summaries.append(
            SessionSummaryOut(
                **workout.model_dump(exclude={"user_id", "notes"}),
                categories=categories[workout.id],
                exercise_count=exercise_count,
                set_count=set_count,
            )
        )
    return summaries


@router.get("/{session_id}")
async def get_session_detail(session_id: PathId, user: CurrentUser, db: DB) -> SessionOut:
    return await load_detail(db, await get_owned(db, session_id, user.id))


@router.patch("/{session_id}")
async def update_session(
    session_id: PathId, body: SessionPatch, user: CurrentUser, db: DB
) -> SessionOut:
    workout = await get_owned(db, session_id, user.id, lock=True)
    changes = body.model_dump(exclude_unset=True)
    if "category_ids" in changes:
        category_ids = set(changes.pop("category_ids"))
        await check_categories(db, category_ids)
        await db.exec(
            delete(WorkoutSessionCategory)
            .where(WorkoutSessionCategory.session_id == session_id)
            .execution_options(**NO_SYNC)
        )
        add_categories(db, session_id, category_ids)
    for field, value in changes.items():
        setattr(workout, field, value)
    await db.commit()
    return await load_detail(db, workout)


@router.post("/{session_id}/end")
async def end_session(session_id: PathId, user: CurrentUser, db: DB) -> SessionOut:
    workout = await get_owned(db, session_id, user.id, lock=True)
    if workout.ended_at is None:
        workout.ended_at = min(utcnow(), workout.started_at + MAX_LENGTH)
    await db.commit()
    return await load_detail(db, workout)


@router.delete("/{session_id}", status_code=status.HTTP_204_NO_CONTENT)
async def delete_session(session_id: PathId, user: CurrentUser, db: DB) -> None:
    await db.delete(await get_owned(db, session_id, user.id, lock=True))
    await db.commit()


@router.post("/{session_id}/exercises", status_code=status.HTTP_201_CREATED)
async def add_exercise(
    session_id: PathId, body: SessionExerciseIn, user: CurrentUser, db: DB
) -> SessionExerciseOut:
    workout = await get_owned(db, session_id, user.id, lock=True)
    if workout.ended_at is not None:
        raise HTTPException(status.HTTP_409_CONFLICT, "This session has ended")
    exercise = await get_visible_exercise(db, body.exercise_id, user.id)
    last = await db.exec(
        select(func.max(SessionExercise.position)).where(SessionExercise.session_id == session_id)
    )
    entry = SessionExercise(
        session_id=session_id, exercise_id=exercise.id, position=(last.one() or 0) + 1
    )
    db.add(entry)
    await db.commit()
    return SessionExerciseOut(
        id=entry.id,
        position=entry.position,
        exercise=ExerciseOut.model_validate(exercise),
        sets=[],
    )


@router.delete("/{session_id}/exercises/{entry_id}", status_code=status.HTTP_204_NO_CONTENT)
async def remove_exercise(session_id: PathId, entry_id: PathId, user: CurrentUser, db: DB) -> None:
    await get_owned(db, session_id, user.id, lock=True)
    entry, _ = await get_entry(db, session_id, entry_id)
    await db.delete(entry)
    await db.flush()
    await db.exec(
        update(SessionExercise)
        .where(SessionExercise.session_id == session_id, SessionExercise.position > entry.position)
        .values(position=SessionExercise.position - 1)
        .execution_options(**NO_SYNC)
    )
    await db.commit()


@router.post(
    "/{session_id}/exercises/{entry_id}/sets",
    response_model=SetOut,
    status_code=status.HTTP_201_CREATED,
)
async def add_set(
    session_id: PathId, entry_id: PathId, body: SetIn, user: CurrentUser, db: DB
) -> WorkoutSet:
    await get_owned(db, session_id, user.id, lock=True)
    _, exercise = await get_entry(db, session_id, entry_id)
    check_set(body, exercise.tracking_type)
    last = await db.exec(
        select(func.max(WorkoutSet.set_number)).where(WorkoutSet.session_exercise_id == entry_id)
    )
    workout_set = WorkoutSet(
        session_exercise_id=entry_id, set_number=(last.one() or 0) + 1, **body.model_dump()
    )
    db.add(workout_set)
    await db.commit()
    return workout_set


@router.put("/{session_id}/exercises/{entry_id}/sets/{set_id}", response_model=SetOut)
async def update_set(
    session_id: PathId, entry_id: PathId, set_id: PathId, body: SetIn, user: CurrentUser, db: DB
) -> WorkoutSet:
    await get_owned(db, session_id, user.id, lock=True)
    _, exercise = await get_entry(db, session_id, entry_id)
    workout_set = await get_set(db, entry_id, set_id)
    check_set(body, exercise.tracking_type)
    for field, value in body.model_dump().items():
        setattr(workout_set, field, value)
    await db.commit()
    return workout_set


@router.delete(
    "/{session_id}/exercises/{entry_id}/sets/{set_id}", status_code=status.HTTP_204_NO_CONTENT
)
async def delete_set(
    session_id: PathId, entry_id: PathId, set_id: PathId, user: CurrentUser, db: DB
) -> None:
    await get_owned(db, session_id, user.id, lock=True)
    await get_entry(db, session_id, entry_id)
    workout_set = await get_set(db, entry_id, set_id)
    removed = workout_set.set_number
    await db.delete(workout_set)
    await db.flush()
    # Postgres checks the unique constraint row by row, so shifting down directly could
    # collide. Going through negative numbers never does.
    in_entry = WorkoutSet.session_exercise_id == entry_id
    for condition, number in (
        (WorkoutSet.set_number > removed, 1 - WorkoutSet.set_number),
        (WorkoutSet.set_number < 0, -WorkoutSet.set_number),
    ):
        await db.exec(
            update(WorkoutSet)
            .where(in_entry, condition)
            .values(set_number=number)
            .execution_options(**NO_SYNC)
        )
    await db.commit()
