"""Queries on logged sets, shared by the statistics and session routes."""

from collections.abc import Collection

from sqlalchemy import and_, case, func
from sqlalchemy.dialects.postgresql import distinct_on
from sqlmodel import select
from sqlmodel.ext.asyncio.session import AsyncSession

from app.models import Exercise, SessionExercise, TrackingType, WorkoutSession, WorkoutSet
from app.schemas.sessions import PreviousOut, SetOut
from app.schemas.stats import BestSet

IS_WEIGHTED = Exercise.tracking_type == TrackingType.weight_reps
VOLUME = case((IS_WEIGHTED, WorkoutSet.weight_kg * WorkoutSet.reps))
E1RM = case(
    (and_(IS_WEIGHTED, WorkoutSet.reps == 1), WorkoutSet.weight_kg),
    (
        and_(IS_WEIGHTED, WorkoutSet.reps <= 12),
        func.round(WorkoutSet.weight_kg * (30 + WorkoutSet.reps) / 30, 2),
    ),
)
# Fits every tracking type, as the values a type does not use are null and do not count.
# Over the same distance the shorter time is better, otherwise the longer one.
BEST_FIRST = (
    E1RM.desc().nulls_last(),
    WorkoutSet.distance_m.desc().nulls_last(),
    case((WorkoutSet.distance_m.is_not(None), WorkoutSet.duration_s)).asc().nulls_last(),
    WorkoutSet.reps.desc().nulls_last(),
    WorkoutSet.duration_s.desc().nulls_last(),
    func.coalesce(WorkoutSet.weight_kg, 0).desc(),
    WorkoutSession.date,
    WorkoutSet.id,
)


def working_sets(user_id: int, *columns):
    """Selects from all of the user's sets that are not warm-ups."""
    return (
        select(*columns)
        .select_from(WorkoutSet)
        .join(SessionExercise, SessionExercise.id == WorkoutSet.session_exercise_id)
        .join(WorkoutSession, WorkoutSession.id == SessionExercise.session_id)
        .join(Exercise, Exercise.id == SessionExercise.exercise_id)
        .where(WorkoutSession.user_id == user_id, WorkoutSet.is_warmup.is_(False))
    )


async def load_best_sets(db: AsyncSession, user_id: int, *filters) -> dict[int, BestSet]:
    """The best set per exercise id."""
    rows = await db.exec(
        working_sets(
            user_id,
            SessionExercise.exercise_id,
            WorkoutSet.weight_kg,
            WorkoutSet.reps,
            WorkoutSet.duration_s,
            WorkoutSet.distance_m,
            E1RM.label("e1rm_kg"),
            WorkoutSession.date,
        )
        .where(*filters)
        .ext(distinct_on(SessionExercise.exercise_id))
        .order_by(SessionExercise.exercise_id, *BEST_FIRST)
    )
    return {row.exercise_id: BestSet.model_validate(row) for row in rows}


async def load_previous(
    db: AsyncSession, workout: WorkoutSession, exercise_ids: Collection[int]
) -> dict[int, PreviousOut]:
    """Per exercise id, the working sets of the latest session started before this one."""
    latest = (
        working_sets(
            workout.user_id, SessionExercise.exercise_id, WorkoutSession.id.label("session_id")
        )
        .where(
            SessionExercise.exercise_id.in_(exercise_ids),
            WorkoutSession.started_at < workout.started_at,
        )
        .ext(distinct_on(SessionExercise.exercise_id))
        .order_by(
            SessionExercise.exercise_id, WorkoutSession.started_at.desc(), WorkoutSession.id.desc()
        )
        .subquery()
    )
    rows = await db.exec(
        working_sets(
            workout.user_id,
            SessionExercise.exercise_id,
            WorkoutSession.id,
            WorkoutSession.date,
            WorkoutSet,
        )
        .join(
            latest,
            and_(
                latest.c.exercise_id == SessionExercise.exercise_id,
                latest.c.session_id == WorkoutSession.id,
            ),
        )
        .order_by(SessionExercise.position, SessionExercise.id, WorkoutSet.set_number)
    )
    previous: dict[int, PreviousOut] = {}
    for exercise_id, session_id, date, workout_set in rows:
        entry = previous.setdefault(
            exercise_id, PreviousOut(session_id=session_id, date=date, sets=[])
        )
        entry.sets.append(SetOut.model_validate(workout_set))
    return previous
