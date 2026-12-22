"""Statistics routes. Queries aggregate in SQL; the rules are in app.stats."""

from datetime import date as Date
from datetime import timedelta

from fastapi import APIRouter, Depends, HTTPException, status
from sqlalchemy import Float, and_, case, extract, func
from sqlalchemy.dialects.postgresql import distinct_on
from sqlmodel import select
from sqlmodel.ext.asyncio.session import AsyncSession

from app.api.deps import DB, CurrentUser, check_near_today
from app.api.exercises import is_favorite_of
from app.api.sessions import end_overdue_sessions
from app.models import (
    BodyMeasurement,
    Exercise,
    SessionExercise,
    TrackingType,
    WorkoutCategory,
    WorkoutSession,
    WorkoutSet,
)
from app.schemas.exercises import CategoryOut, ExerciseOut
from app.schemas.stats import (
    BestSet,
    CategorySets,
    ExercisePoint,
    ExerciseProgress,
    ExerciseSummary,
    Overview,
)
from app.schemas.types import PathId
from app.stats import insights, rules

router = APIRouter(prefix="/stats", tags=["stats"], dependencies=[Depends(end_overdue_sessions)])

CATEGORY_DAYS = 28
CATEGORY_LOOKBACK_DAYS = 60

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


async def load_days(db: AsyncSession, user_id: int, today: Date) -> list[rules.Day]:
    """All training days, oldest first. Volume and sets only as far back as they are shown."""
    seconds = extract(
        "epoch", func.coalesce(WorkoutSession.ended_at, func.now()) - WorkoutSession.started_at
    )
    days = await db.exec(
        select(
            WorkoutSession.date,
            func.count(WorkoutSession.id),
            func.sum(seconds, type_=Float),
        )
        .where(WorkoutSession.user_id == user_id, WorkoutSession.date <= today)
        .group_by(WorkoutSession.date)
        .order_by(WorkoutSession.date)
    )
    since = min(
        rules.previous_month(today)[0],
        rules.week_start(today) - (rules.WEEKS_SHOWN - 1) * rules.WEEK,
    )
    rows = await db.exec(
        working_sets(
            user_id,
            WorkoutSession.date,
            func.count(WorkoutSet.id),
            func.coalesce(func.sum(VOLUME), 0),
        )
        .where(WorkoutSession.date.between(since, today))
        .group_by(WorkoutSession.date)
    )
    logged = {day: (sets, volume) for day, sets, volume in rows}
    return [
        rules.Day(day, sessions, float(length) / 60, *logged.get(day, (0, 0)))
        for day, sessions, length in days
    ]


async def load_categories(
    db: AsyncSession, user_id: int, today: Date
) -> list[tuple[WorkoutCategory, int, Date]]:
    """Category, its sets of the last 28 days and its last date, looking back 60 days."""
    recent = func.count(WorkoutSet.id).filter(
        WorkoutSession.date > today - timedelta(days=CATEGORY_DAYS)
    )
    rows = await db.exec(
        working_sets(user_id, WorkoutCategory, recent, func.max(WorkoutSession.date))
        .join(WorkoutCategory, WorkoutCategory.id == Exercise.category_id)
        .where(
            WorkoutSession.date <= today,
            WorkoutSession.date > today - timedelta(days=CATEGORY_LOOKBACK_DAYS),
        )
        .group_by(WorkoutCategory.id)
        .order_by(recent.desc(), WorkoutCategory.position, WorkoutCategory.id)
    )
    return rows.all()


async def load_lifts(db: AsyncSession, user_id: int, today: Date) -> list[rules.Lift]:
    """The recent sessions' best lifts with the best before each, newest first."""
    best = (
        working_sets(
            user_id,
            SessionExercise.exercise_id,
            Exercise.name,
            WorkoutSession.id.label("session_id"),
            WorkoutSession.date,
            WorkoutSession.started_at,
            WorkoutSet.weight_kg,
            WorkoutSet.reps,
            E1RM.label("e1rm"),
        )
        .where(IS_WEIGHTED, WorkoutSession.date <= today)
        .ext(distinct_on(SessionExercise.exercise_id, WorkoutSession.id))
        .order_by(SessionExercise.exercise_id, WorkoutSession.id, *BEST_FIRST)
        .subquery()
    )
    previous = func.max(best.c.e1rm).over(
        partition_by=best.c.exercise_id,
        order_by=(best.c.date, best.c.started_at, best.c.session_id),
        rows=(None, -1),
    )
    lifts = select(best, previous.label("previous")).subquery()
    rows = await db.exec(
        select(
            lifts.c.exercise_id,
            lifts.c.name,
            lifts.c.session_id,
            lifts.c.date,
            lifts.c.weight_kg,
            lifts.c.reps,
            lifts.c.e1rm,
            lifts.c.previous,
        )
        .where(lifts.c.date > today - timedelta(days=rules.PLATEAU_DAYS))
        .order_by(lifts.c.date.desc(), lifts.c.started_at.desc(), lifts.c.name, lifts.c.exercise_id)
    )
    return [rules.Lift(*row) for row in rows]


@router.get("/overview")
async def get_overview(today: Date, user: CurrentUser, db: DB) -> Overview:
    check_near_today(today, ("query", "today"))
    days = await load_days(db, user.id, today)
    categories = await load_categories(db, user.id, today)
    lifts = await load_lifts(db, user.id, today)
    measured = (
        await db.exec(
            select(BodyMeasurement.date, BodyMeasurement.weight_kg)
            .where(BodyMeasurement.user_id == user.id, BodyMeasurement.date <= today)
            .order_by(BodyMeasurement.date.desc())
        )
    ).all()
    weights = [rules.Weight(*row) for row in measured if row[1] is not None]

    week = rules.week_progress(days, user.weekly_goal, today)
    records = rules.find_records(lifts, today)
    total_sessions = sum(day.sessions for day in days)
    last_trained = {category.slug: (category.name, last) for category, _, last in categories}
    return Overview(
        week=week,
        streak_weeks=rules.streak_weeks(days, user.weekly_goal, today),
        month=rules.month_totals(days, today),
        weeks=rules.week_totals(days, today),
        categories=[
            CategorySets(category=CategoryOut.model_validate(category), sets=sets)
            for category, sets, _ in categories
            if sets
        ],
        records=records,
        body=rules.body_change(weights),
        total_sessions=total_sessions,
        insights=insights.choose(
            [
                insights.measure_due(measured[0][0] if measured else None, total_sessions, today),
                insights.weight_trend(weights, user.phase, user.phase_started_on, today),
                insights.plateau(rules.find_plateau(lifts, today)),
                insights.neglected(last_trained, today),
                insights.inactive(days[-1].date if days else None, today),
                insights.goal_met(week),
                insights.record(records, today),
            ]
        ),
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


@router.get("/exercises")
async def list_logged_exercises(user: CurrentUser, db: DB) -> list[ExerciseSummary]:
    last_date = func.max(WorkoutSession.date)
    rows = (
        await db.exec(
            working_sets(
                user.id,
                Exercise,
                is_favorite_of(user.id),
                func.count(WorkoutSession.id.distinct()),
                last_date,
            )
            .group_by(Exercise.id)
            .order_by(last_date.desc(), func.max(WorkoutSession.started_at).desc(), Exercise.name)
        )
    ).all()
    best = await load_best_sets(db, user.id)
    return [
        ExerciseSummary(
            exercise=ExerciseOut.of(exercise, is_favorite),
            sessions=sessions,
            last_date=last,
            best=best.get(exercise.id),
        )
        for exercise, is_favorite, sessions, last in rows
    ]


@router.get("/exercises/{exercise_id}")
async def get_exercise_progress(exercise_id: PathId, user: CurrentUser, db: DB) -> ExerciseProgress:
    this_exercise = SessionExercise.exercise_id == exercise_id
    points = (
        await db.exec(
            working_sets(
                user.id,
                WorkoutSession.date,
                WorkoutSession.id.label("session_id"),
                func.max(WorkoutSet.weight_kg).label("top_weight_kg"),
                func.max(E1RM).label("e1rm_kg"),
                func.sum(VOLUME).label("volume_kg"),
                func.coalesce(func.sum(WorkoutSet.reps), 0).label("reps"),
                func.sum(WorkoutSet.duration_s).label("duration_s"),
                func.sum(WorkoutSet.distance_m).label("distance_m"),
                func.count(WorkoutSet.id).label("sets"),
            )
            .where(this_exercise)
            .group_by(WorkoutSession.id)
            .order_by(WorkoutSession.date, WorkoutSession.started_at)
        )
    ).all()
    if not points:
        raise HTTPException(status.HTTP_404_NOT_FOUND, "You have not logged this exercise yet")
    query = select(Exercise, is_favorite_of(user.id)).where(Exercise.id == exercise_id)
    best = await load_best_sets(db, user.id, this_exercise)
    return ExerciseProgress(
        exercise=ExerciseOut.of(*(await db.exec(query)).one()),
        best=best.get(exercise_id),
        points=[ExercisePoint.model_validate(point) for point in points],
    )
