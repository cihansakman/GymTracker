"""Statistics routes. Queries aggregate in SQL; the rules are in app.stats."""

import calendar
from collections import Counter
from datetime import date as Date
from datetime import timedelta
from typing import Annotated

from fastapi import APIRouter, Depends, HTTPException, Query, status
from sqlalchemy import Float, Integer, extract, func
from sqlalchemy.dialects.postgresql import ARRAY, aggregate_order_by, distinct_on
from sqlmodel import select
from sqlmodel.ext.asyncio.session import AsyncSession

from app.api.deps import DB, CurrentUser, check_near_today, invalid
from app.api.exercises import is_favorite_of
from app.api.sessions import end_overdue_sessions
from app.models import (
    BodyMeasurement,
    Exercise,
    SessionExercise,
    WorkoutCategory,
    WorkoutSession,
    WorkoutSet,
)
from app.schemas.exercises import CategoryOut, ExerciseOut
from app.schemas.stats import (
    CategorySets,
    ExercisePaws,
    ExercisePoint,
    ExerciseProgress,
    ExerciseSummary,
    MonthPaws,
    MonthRecap,
    MoodDays,
    Overview,
)
from app.schemas.types import PathId
from app.stats import insights, rules
from app.stats.queries import (
    BEST_FIRST,
    E1RM,
    IS_WEIGHTED,
    load_best_sets,
    load_calories,
    load_paws,
    working_sets,
)

router = APIRouter(prefix="/stats", tags=["stats"], dependencies=[Depends(end_overdue_sessions)])

CATEGORY_DAYS = 28
CATEGORY_LOOKBACK_DAYS = 60


async def load_days(db: AsyncSession, user_id: int, today: Date) -> list[rules.Day]:
    """All training days, oldest first. Their totals only as far back as they are shown."""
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
    shown = WorkoutSession.date.between(since, today)
    sets = dict(
        (
            await db.exec(
                working_sets(user_id, WorkoutSession.date, func.count(WorkoutSet.id))
                .where(shown)
                .group_by(WorkoutSession.date)
            )
        ).all()
    )
    calories = Counter()
    for day, burned in await load_calories(db, user_id, shown):
        calories[day] += burned
    paws = Counter()
    for visit, result in await load_paws(db, user_id, rules.previous_month(today)[0], today):
        paws[visit.date] += result.paws
    return [
        rules.Day(day, sessions, float(length) / 60, sets.get(day, 0), calories[day], paws[day])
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


async def load_lifts(
    db: AsyncSession, user_id: int, today: Date, days: int = rules.PLATEAU_DAYS
) -> list[rules.Lift]:
    """The best lifts of the sessions of the last days with the best before each, newest first."""
    best = (
        working_sets(
            user_id,
            SessionExercise.exercise_id,
            Exercise.name,
            Exercise.equipment,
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
            lifts.c.equipment,
        )
        .where(lifts.c.date > today - timedelta(days=days))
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


@router.get("/paws")
async def get_paws(today: Date, user: CurrentUser, db: DB) -> list[MonthPaws]:
    """The last 12 months from the first one with a session on, latest first."""
    check_near_today(today, ("query", "today"))
    since = (today.replace(day=1) - timedelta(days=334)).replace(day=1)
    first = (
        await db.exec(
            select(func.min(WorkoutSession.date)).where(
                WorkoutSession.user_id == user.id, WorkoutSession.date.between(since, today)
            )
        )
    ).one()
    totals: dict[Date, Counter] = {}
    month = today.replace(day=1)
    while month >= (first or today).replace(day=1):
        totals[month] = Counter()
        month = (month - timedelta(days=1)).replace(day=1)
    names = {}
    for visit, result in await load_paws(db, user.id, since, today):
        names[visit.exercise_id] = visit.name
        totals[visit.date.replace(day=1)][visit.exercise_id] += result.paws
    return [
        MonthPaws(
            month=month,
            paws=paws.total(),
            exercises=rank_paws(paws, names),
        )
        for month, paws in totals.items()
    ]


@router.get("/recap")
async def get_recap(
    today: Date,
    month: Annotated[str, Query(pattern=r"^\d{4}-(0[1-9]|1[0-2])$")],
    user: CurrentUser,
    db: DB,
) -> MonthRecap:
    """One month at a glance, also while it is still running."""
    check_near_today(today, ("query", "today"))
    year, number = (int(part) for part in month.split("-"))
    if not 2000 <= year <= today.year or (year, number) > (today.year, today.month):
        raise invalid(("query", "month"), "Must be a month up to this one")
    start = Date(year, number, 1)
    length = calendar.monthrange(year, number)[1]
    finished = start.replace(day=length) < today
    end = start.replace(day=length) if finished else today
    before_start, before_end = rules.previous_month(end)
    if finished:
        before_end = start - timedelta(days=1)

    days = await load_days(db, user.id, end)
    previous = rules.recap_totals(days, before_start, before_end)
    moods: dict[Date, str] = {}
    rows = await db.exec(
        select(WorkoutSession.date, WorkoutSession.mood)
        .where(
            WorkoutSession.user_id == user.id,
            WorkoutSession.date.between(start, end),
            WorkoutSession.mood.is_not(None),
        )
        .order_by(WorkoutSession.started_at)
    )
    for day, mood in rows:
        moods[day] = mood  # as in the calendar, the last session of a day decides
    names, earned = {}, Counter()
    for visit, result in await load_paws(db, user.id, start, end):
        names[visit.exercise_id] = visit.name
        earned[visit.exercise_id] += result.paws
    return MonthRecap(
        month=start,
        finished=finished,
        totals=rules.recap_totals(days, start, end),
        previous=previous if previous.sessions else None,
        moods=[
            MoodDays(mood=mood, days=count) for mood, count in Counter(moods.values()).most_common()
        ],
        records=rules.month_records(await load_lifts(db, user.id, end, length), start, end),
        exercises=rank_paws(earned, names),
    )


def rank_paws(paws: Counter, names: dict[int, str]) -> list[ExercisePaws]:
    """Most paws first, without the exercises that earned none."""
    return [
        ExercisePaws(exercise_id=id, name=names[id], paws=count)
        for id, count in sorted(paws.items(), key=lambda item: (-item[1], names[item[0]]))
        if count
    ]


@router.get("/exercises")
async def list_logged_exercises(user: CurrentUser, db: DB) -> list[ExerciseSummary]:
    last_date = func.max(WorkoutSession.date)
    # Its place in the latest session, as the one added last comes first.
    last_position = func.array_agg(
        aggregate_order_by(
            SessionExercise.position,
            WorkoutSession.date.desc(),
            WorkoutSession.started_at.desc(),
            SessionExercise.position.desc(),
        ),
        type_=ARRAY(Integer),
    )[1]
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
            .order_by(
                last_date.desc(),
                func.max(WorkoutSession.started_at).desc(),
                last_position.desc(),
            )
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
