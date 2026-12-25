"""Workout sessions with their exercises and sets.

Every write locks the session row first (get_owned with lock=True). That serialises changes
to one session, which keeps positions and set numbers consistent under concurrent requests.
"""

from collections import Counter, defaultdict
from datetime import UTC, datetime, timedelta
from datetime import date as Date
from typing import Annotated

from fastapi import APIRouter, Depends, HTTPException, Query, status
from sqlalchemy import delete, func, update
from sqlalchemy.exc import IntegrityError
from sqlmodel import select
from sqlmodel.ext.asyncio.session import AsyncSession

from app.api.deps import (
    DB,
    CurrentUser,
    check_categories,
    check_near_today,
    invalid,
    load_categories,
)
from app.api.exercises import get_visible_exercise, is_favorite_of
from app.api.routines import get_owned_routine
from app.core.config import settings
from app.models import (
    Exercise,
    RoutineCategory,
    RoutineExercise,
    SessionExercise,
    TrackingType,
    User,
    WorkoutSession,
    WorkoutSessionCategory,
    WorkoutSet,
    utcnow,
)
from app.schemas.exercises import ExerciseOut
from app.schemas.sessions import (
    OrderIn,
    PastSessionIn,
    SessionExerciseIn,
    SessionExerciseOut,
    SessionIn,
    SessionOut,
    SessionPatch,
    SessionSummaryOut,
    SetIn,
    SetOut,
    SwapIn,
)
from app.schemas.types import PathId
from app.stats.queries import load_best_sets, load_calories, load_paws, load_previous

MAX_LENGTH = timedelta(minutes=settings.session_max_minutes)
MAX_RANGE_DAYS = 62
PAST_MAX_LENGTH = timedelta(hours=6)
PAST_MAX_AGE = timedelta(days=2 * 365 + 1)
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


async def shift_positions(db: AsyncSession, session_id: int, after: int, by: int) -> None:
    await db.exec(
        update(SessionExercise)
        .where(SessionExercise.session_id == session_id, SessionExercise.position > after)
        .values(position=SessionExercise.position + by)
        .execution_options(**NO_SYNC)
    )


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


async def load_entries(
    db: AsyncSession, workout: WorkoutSession, *filters
) -> list[SessionExerciseOut]:
    """The session's exercises. Always the same few queries, however many there are."""
    entries = (
        await db.exec(
            select(SessionExercise, Exercise, is_favorite_of(workout.user_id))
            .join(Exercise, Exercise.id == SessionExercise.exercise_id)
            .where(SessionExercise.session_id == workout.id, *filters)
            .order_by(SessionExercise.position, SessionExercise.id)
        )
    ).all()
    if not entries:
        return []
    sets = defaultdict(list)
    rows = await db.exec(
        select(WorkoutSet)
        .where(WorkoutSet.session_exercise_id.in_([entry.id for entry, *_ in entries]))
        .order_by(WorkoutSet.set_number)
    )
    for row in rows:
        sets[row.session_exercise_id].append(SetOut.model_validate(row))
    exercise_ids = {exercise.id for _, exercise, _ in entries}
    previous = await load_previous(db, workout, exercise_ids)
    best = await load_best_sets(
        db,
        workout.user_id,
        SessionExercise.exercise_id.in_(exercise_ids),
        WorkoutSession.started_at < workout.started_at,
    )
    rated = await load_paws(
        db,
        workout.user_id,
        workout.date,
        workout.date,
        SessionExercise.exercise_id.in_(exercise_ids),
        WorkoutSession.started_at <= workout.started_at,
    )
    paws = {visit.exercise_id: result for visit, result in rated if visit.session_id == workout.id}
    return [
        SessionExerciseOut(
            id=entry.id,
            position=entry.position,
            target_sets=entry.target_sets,
            exercise=ExerciseOut.of(exercise, is_favorite),
            sets=sets[entry.id],
            previous=previous.get(exercise.id),
            best=best.get(exercise.id),
            paws=paws[exercise.id].paws if exercise.id in paws else 0,
            sets_mark=exercise.id in paws and paws[exercise.id].sets_mark,
        )
        for entry, exercise, is_favorite in entries
    ]


async def load_detail(db: AsyncSession, workout: WorkoutSession) -> SessionOut:
    categories = await load_categories(db, WorkoutSessionCategory.session_id, [workout.id])
    calories = []
    if workout.ended_at is not None:
        calories = await load_calories(db, workout.user_id, WorkoutSession.id == workout.id)
    return SessionOut(
        **workout.model_dump(exclude={"user_id"}),
        auto_end_at=workout.started_at + MAX_LENGTH,
        calories=(calories[0][1] or None) if calories else None,
        categories=categories[workout.id],
        exercises=await load_entries(db, workout),
    )


def add_categories(db: AsyncSession, session_id: int, category_ids: set[int]) -> None:
    db.add_all(
        WorkoutSessionCategory(session_id=session_id, category_id=category_id)
        for category_id in category_ids
    )


async def create_session(
    db: AsyncSession, user: User, body: SessionIn, **times: datetime
) -> SessionOut:
    category_ids = set(body.category_ids or ())
    await check_categories(db, category_ids)
    planned = []
    if body.routine_id is not None:
        # Locked, so an edit at the same time is copied either completely or not at all.
        routine = await get_owned_routine(db, body.routine_id, user.id, lock=True)
        if routine.last_used_on is None or routine.last_used_on < body.date:
            routine.last_used_on = body.date
        planned = (
            await db.exec(select(RoutineExercise).where(RoutineExercise.routine_id == routine.id))
        ).all()
        if not category_ids:
            routine_categories = select(RoutineCategory.category_id).where(
                RoutineCategory.routine_id == routine.id
            )
            category_ids = set(await db.exec(routine_categories))

    in_phase = user.phase_started_on is None or body.date >= user.phase_started_on
    workout = WorkoutSession(
        user_id=user.id,
        date=body.date,
        mood=body.mood,
        phase=user.phase if in_phase else None,
        **times,
    )
    db.add(workout)
    try:
        await db.flush()
    except IntegrityError as error:
        # The partial unique index allows one open session per user, also in a race.
        if error.orig.diag.constraint_name != "uq_workout_sessions_one_open":
            raise
        raise HTTPException(status.HTTP_409_CONFLICT, "A session is already open") from error
    add_categories(db, workout.id, category_ids)
    db.add_all(
        SessionExercise(
            session_id=workout.id,
            **item.model_dump(include=("exercise_id", "position", "target_sets")),
        )
        for item in planned
    )
    await db.commit()
    return await load_detail(db, workout)


@router.post("", status_code=status.HTTP_201_CREATED)
async def start_session(body: SessionIn, user: CurrentUser, db: DB) -> SessionOut:
    check_near_today(body.date, ("body", "date"))
    return await create_session(db, user, body)


@router.post("/past", status_code=status.HTTP_201_CREATED)
async def log_past_session(body: PastSessionIn, user: CurrentUser, db: DB) -> SessionOut:
    now = utcnow()
    if body.ended_at > now:
        raise invalid(("body", "ended_at"), "Must not be in the future")
    if not timedelta(0) < body.ended_at - body.started_at <= PAST_MAX_LENGTH:
        raise invalid(("body", "ended_at"), "Must be after the start, and within 6 hours of it")
    if body.started_at < now - PAST_MAX_AGE:
        raise invalid(("body", "started_at"), "Must be within the last 2 years")
    if abs((body.date - body.started_at.astimezone(UTC).date()).days) > 1:
        raise invalid(("body", "date"), "Must be the day of the start")
    return await create_session(db, user, body, started_at=body.started_at, ended_at=body.ended_at)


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
    categories = await load_categories(db, WorkoutSessionCategory.session_id, ids)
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
    paws = Counter()
    for visit, result in await load_paws(db, user.id, start, end):
        paws[visit.session_id] += result.paws
    summaries = []
    for workout in workouts:
        exercise_count, set_count = counts.get(workout.id, (0, 0))
        summaries.append(
            SessionSummaryOut(
                **workout.model_dump(exclude={"user_id", "notes", "arranged"}),
                categories=categories[workout.id],
                exercise_count=exercise_count,
                set_count=set_count,
                paws=paws[workout.id],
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
    exercise, _ = await get_visible_exercise(db, body.exercise_id, user.id)
    if workout.arranged:
        # The latest one is shown first, and here positions are what is shown.
        await shift_positions(db, session_id, after=0, by=1)
        position = 1
    else:
        in_session = SessionExercise.session_id == session_id
        last = await db.exec(select(func.max(SessionExercise.position)).where(in_session))
        position = (last.one() or 0) + 1
    entry = SessionExercise(session_id=session_id, exercise_id=exercise.id, position=position)
    db.add(entry)
    await db.flush()
    [added] = await load_entries(db, workout, SessionExercise.id == entry.id)
    await db.commit()
    return added


@router.put("/{session_id}/exercises/order", status_code=status.HTTP_204_NO_CONTENT)
async def arrange_exercises(session_id: PathId, body: OrderIn, user: CurrentUser, db: DB) -> None:
    workout = await get_owned(db, session_id, user.id, lock=True)
    rows = await db.exec(select(SessionExercise).where(SessionExercise.session_id == session_id))
    entries = {entry.id: entry for entry in rows}
    if sorted(body.entry_ids) != sorted(entries):
        raise HTTPException(status.HTTP_409_CONFLICT, "The exercises changed in the meantime")
    for position, entry_id in enumerate(body.entry_ids, 1):
        entries[entry_id].position = position
    workout.arranged = True
    await db.commit()


@router.put("/{session_id}/exercises/{entry_id}")
async def swap_exercise(
    session_id: PathId, entry_id: PathId, body: SwapIn, user: CurrentUser, db: DB
) -> SessionOut:
    """Puts another exercise in the place of this one.

    With sets already logged, move_sets decides: they were done on the new exercise all along,
    or they stay, and the new exercise comes right after with the sets still to do.
    """
    workout = await get_owned(db, session_id, user.id, lock=True)
    entry, current = await get_entry(db, session_id, entry_id)
    exercise, _ = await get_visible_exercise(db, body.exercise_id, user.id)
    warmups = (
        await db.exec(
            select(WorkoutSet.is_warmup).where(WorkoutSet.session_exercise_id == entry_id)
        )
    ).all()
    if exercise.id == current.id:
        pass  # done already, for example by a request whose answer got lost
    elif not warmups or body.move_sets:
        if warmups and exercise.tracking_type != current.tracking_type:
            raise invalid(("body", "exercise_id"), "These sets do not fit that exercise")
        entry.exercise_id = exercise.id
    else:
        left = None
        if entry.target_sets is not None:
            done = max(1, warmups.count(False))
            left = max(1, entry.target_sets - done)
            entry.target_sets = done
        await shift_positions(db, session_id, after=entry.position, by=1)
        db.add(
            SessionExercise(
                session_id=session_id,
                exercise_id=exercise.id,
                position=entry.position + 1,
                target_sets=left,
            )
        )
    await db.commit()
    return await load_detail(db, workout)


@router.delete("/{session_id}/exercises/{entry_id}", status_code=status.HTTP_204_NO_CONTENT)
async def remove_exercise(session_id: PathId, entry_id: PathId, user: CurrentUser, db: DB) -> None:
    await get_owned(db, session_id, user.id, lock=True)
    entry, _ = await get_entry(db, session_id, entry_id)
    await db.delete(entry)
    await db.flush()
    await shift_positions(db, session_id, after=entry.position, by=-1)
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
