"""Statistics rules as pure functions on plain rows, without a database.

"The last N days" always includes today, so it means dates after today - N.
"""

import calendar
from bisect import bisect_right
from collections.abc import Sequence
from datetime import date as Date
from datetime import timedelta
from decimal import Decimal
from typing import NamedTuple

from app.schemas.stats import (
    BodyChange,
    MonthTotals,
    RecapTotals,
    RecordOut,
    WeekProgress,
    WeekTotals,
)

WEEK = timedelta(days=7)
WEEKS_SHOWN = 8
RECORD_DAYS = 30
RECORDS_SHOWN = 30
PLATEAU_DAYS = 42
PLATEAU_RECENT_DAYS = 21
PLATEAU_SESSIONS = 4
# MET values: energy use as a multiple of resting, about 1 kcal per kg and hour. Weights include
# the rest between sets.
MET_WEIGHTS = 3.5
MET_CARDIO = 7


class Day(NamedTuple):
    """Totals of one training day."""

    date: Date
    sessions: int
    minutes: float = 0
    sets: int = 0
    calories: int = 0
    paws: int = 0


class Lift(NamedTuple):
    """The best set of one weight_reps exercise in one session.

    e1rm_kg is None when no set had at most 12 reps. previous_e1rm_kg is the best of all
    earlier sessions.
    """

    exercise_id: int
    name: str
    session_id: int
    date: Date
    weight_kg: Decimal
    reps: int
    e1rm_kg: Decimal | None
    previous_e1rm_kg: Decimal | None
    equipment: str | None = None


class Weight(NamedTuple):
    date: Date
    weight_kg: Decimal


def weight_on(weights: Sequence[Weight], day: Date) -> Decimal | None:
    """The latest weight up to that day, or else the first one after it. Expects oldest first."""
    if not weights:
        return None
    later = bisect_right(weights, day, key=lambda weight: weight.date)
    return weights[max(later - 1, 0)].weight_kg


def estimate_calories(weight_kg: Decimal, seconds: float, cardio_seconds: float) -> int:
    """A rough estimate, so rounded to tens."""
    cardio = min(cardio_seconds, seconds)
    hours = (MET_CARDIO * cardio + MET_WEIGHTS * (seconds - cardio)) / 3600
    return round(float(weight_kg) * hours / 10) * 10


def days_since(day: Date, today: Date) -> int:
    return (today - day).days


def week_start(day: Date) -> Date:
    return day - timedelta(days=day.weekday())


def week_progress(days: Sequence[Day], goal: int, today: Date) -> WeekProgress:
    dates = sorted(day.date for day in days if week_start(today) <= day.date <= today)
    return WeekProgress(days_trained=len(dates), goal=goal, dates=dates)


def streak_weeks(days: Sequence[Day], goal: int, today: Date) -> int:
    trained: dict[Date, int] = {}
    for day in days:
        start = week_start(day.date)
        trained[start] = trained.get(start, 0) + 1
    current = week_start(today)
    streak = 1 if trained.get(current, 0) >= goal else 0
    week = current - WEEK
    while trained.get(week, 0) >= goal:
        streak += 1
        week -= WEEK
    return streak


def previous_month(today: Date) -> tuple[Date, Date]:
    """The same days of last month: its first day, and today's day or its last day."""
    last = today.replace(day=1) - timedelta(days=1)
    length = calendar.monthrange(last.year, last.month)[1]
    return last.replace(day=1), last.replace(day=min(today.day, length))


def month_totals(days: Sequence[Day], today: Date) -> MonthTotals:
    start, end = previous_month(today)
    current = [day for day in days if today.replace(day=1) <= day.date <= today]
    previous = [day for day in days if start <= day.date <= end]
    return MonthTotals(
        sessions=sum(day.sessions for day in current),
        sessions_previous=sum(day.sessions for day in previous),
        calories=sum(day.calories for day in current) or None,
        calories_previous=sum(day.calories for day in previous) or None,
        sets=sum(day.sets for day in current),
        minutes=round(sum(day.minutes for day in current)),
        paws=sum(day.paws for day in current),
        paws_previous=sum(day.paws for day in previous),
    )


def week_totals(days: Sequence[Day], today: Date) -> list[WeekTotals]:
    totals = []
    for ago in reversed(range(WEEKS_SHOWN)):
        start = week_start(today) - ago * WEEK
        week = [day for day in days if start <= day.date < start + WEEK]
        totals.append(
            WeekTotals(
                start=start,
                sessions=sum(day.sessions for day in week),
                calories=sum(day.calories for day in week) or None,
                sets=sum(day.sets for day in week),
                minutes=round(sum(day.minutes for day in week)),
            )
        )
    return totals


def find_records(lifts: Sequence[Lift], today: Date) -> list[RecordOut]:
    """Lifts that beat every earlier session. Expects and keeps newest first."""
    return [
        RecordOut(**lift._asdict())
        for lift in lifts
        if days_since(lift.date, today) < RECORD_DAYS
        and lift.e1rm_kg is not None
        and lift.previous_e1rm_kg is not None
        and lift.e1rm_kg > lift.previous_e1rm_kg
    ][:RECORDS_SHOWN]


def recap_totals(days: Sequence[Day], start: Date, end: Date) -> RecapTotals:
    """Everything from start to end, both included."""
    found = [day for day in days if start <= day.date <= end]
    return RecapTotals(
        days=len(found),
        sessions=sum(day.sessions for day in found),
        sets=sum(day.sets for day in found),
        minutes=round(sum(day.minutes for day in found)),
        calories=sum(day.calories for day in found) or None,
        paws=sum(day.paws for day in found),
    )


def month_records(lifts: Sequence[Lift], start: Date, end: Date) -> list[RecordOut]:
    """Per exercise the best lift of the month, if it beat everything before that month.

    Expects newest first. The biggest step comes first.
    """
    best: dict[int, RecordOut] = {}
    for lift in reversed(lifts):
        if not start <= lift.date <= end or None in (lift.e1rm_kg, lift.previous_e1rm_kg):
            continue
        if lift.e1rm_kg > lift.previous_e1rm_kg:
            record = RecordOut(**lift._asdict())
            if lift.exercise_id in best:
                record.previous_e1rm_kg = best[lift.exercise_id].previous_e1rm_kg
            best[lift.exercise_id] = record
    step = lambda record: record.e1rm_kg / record.previous_e1rm_kg if record.previous_e1rm_kg else 1
    return sorted(best.values(), key=lambda record: (-step(record), record.name))


def find_plateau(lifts: Sequence[Lift], today: Date) -> Lift | None:
    """The best recent lift of the most trained exercise that stopped improving.

    Expects newest first.
    """
    by_exercise: dict[int, list[Lift]] = {}
    for lift in lifts:
        if days_since(lift.date, today) < PLATEAU_DAYS:
            by_exercise.setdefault(lift.exercise_id, []).append(lift)
    # sorted() is stable, so of equally trained exercises the latest one comes first.
    for sessions in sorted(by_exercise.values(), key=len, reverse=True):
        if len(sessions) < PLATEAU_SESSIONS:
            return None
        recent = [lift for lift in sessions if days_since(lift.date, today) < PLATEAU_RECENT_DAYS]
        rated = [lift for lift in recent if lift.e1rm_kg is not None]
        if not rated:
            continue
        best = max(rated, key=lambda lift: lift.e1rm_kg)
        before = recent[-1].previous_e1rm_kg  # the best before the recent days
        if before is not None and best.e1rm_kg <= before:
            return best
    return None


def closest(
    weights: Sequence[Weight], latest: Weight, days: int, low: int, high: int | None = None
):
    """The weight nearest to `days` before the latest, at least low and at most high days."""
    candidates = [
        weight
        for weight in weights
        if low <= (gap := days_since(weight.date, latest.date)) and (high is None or gap <= high)
    ]
    key = lambda weight: abs(days_since(weight.date, latest.date) - days)
    return min(candidates, key=key, default=None)


def body_change(weights: Sequence[Weight]) -> BodyChange | None:
    """Expects newest first."""
    if not weights:
        return None
    latest = weights[0]
    earlier = closest(weights, latest, days=30, low=7)
    return BodyChange(
        date=latest.date,
        weight_kg=latest.weight_kg,
        change_kg=latest.weight_kg - earlier.weight_kg if earlier else None,
        change_days=days_since(earlier.date, latest.date) if earlier else None,
    )
