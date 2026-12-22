from datetime import date, timedelta
from decimal import Decimal

import pytest

from app.stats.rules import (
    Day,
    Lift,
    Weight,
    body_change,
    estimate_calories,
    find_plateau,
    find_records,
    month_totals,
    previous_month,
    streak_weeks,
    week_progress,
    week_totals,
    weight_on,
)

TODAY = date(2026, 12, 23)  # a Wednesday


def ago(days: int) -> date:
    return TODAY - timedelta(days=days)


def day(days_ago: int, **values) -> Day:
    return Day(ago(days_ago), values.pop("sessions", 1), **values)


def lift(days_ago: int, e1rm, previous, exercise_id: int = 1) -> Lift:
    def decimal(value):
        return None if value is None else Decimal(value)

    values = (Decimal(80), 5, decimal(e1rm), decimal(previous))
    return Lift(exercise_id, f"Lift {exercise_id}", 100 - days_ago, ago(days_ago), *values)


def test_week_starts_on_monday():
    week = week_progress([day(3), day(2), day(0, sessions=2)], 3, TODAY)
    assert (week.days_trained, week.dates) == (2, [ago(2), TODAY])


@pytest.mark.parametrize(
    "days_ago, streak",
    [
        ([], 0),
        ([0], 0),  # the current week is not met yet
        ([0, 1], 1),
        ([0, 3, 4], 1),  # an unmet current week does not break it
        ([0, 1, 3, 4, 10, 11], 3),
        ([0, 1, 3, 10, 11], 1),  # last week was missed
        ([0, 1, 10, 11], 1),
    ],
)
def test_streak(days_ago, streak):
    assert streak_weeks([day(n) for n in days_ago], 2, TODAY) == streak


@pytest.mark.parametrize(
    "today, expected",
    [
        (date(2026, 3, 31), (date(2026, 2, 1), date(2026, 2, 28))),
        (date(2028, 3, 30), (date(2028, 2, 1), date(2028, 2, 29))),
        (date(2026, 2, 28), (date(2026, 1, 1), date(2026, 1, 28))),
        (date(2026, 1, 1), (date(2025, 12, 1), date(2025, 12, 1))),
    ],
)
def test_previous_month(today, expected):
    assert previous_month(today) == expected


def test_month_totals():
    days = [
        Day(date(2026, 11, 24), 1, 60, 9, 900),  # after the same days of last month
        Day(date(2026, 11, 23), 1, 60, 5, 500),
        Day(date(2026, 11, 1), 1, 60, 5, 50),
        Day(date(2026, 12, 1), 2, 50.4, 7, 70),
        Day(TODAY, 1, 10.2, 1, 10),
    ]
    month = month_totals(days, TODAY)
    assert (month.sessions, month.sessions_previous) == (3, 2)
    assert (month.calories, month.calories_previous) == (80, 550)
    assert (month.sets, month.minutes) == (8, 61)


def test_calories():
    assert estimate_calories(Decimal(80), 3600, 0) == 280
    assert estimate_calories(Decimal(80), 3600, 1800) == 420
    assert estimate_calories(Decimal(80), 3600, 9000) == 560  # not longer than the session


def test_weight_on():
    weights = [Weight(ago(20), Decimal(80)), Weight(ago(10), Decimal(82))]
    days = (30, 20, 11, 10, 0)
    assert [weight_on(weights, ago(n)) for n in days] == [80, 80, 80, 82, 82]
    assert weight_on([], TODAY) is None


def test_week_totals():
    weeks = week_totals([day(0, sets=2), day(3, sets=3), day(51, sets=4), day(52, sets=5)], TODAY)
    assert [w.sets for w in weeks] == [4, 0, 0, 0, 0, 0, 3, 2]
    assert weeks[0].start == date(2026, 11, 2) and weeks[-1].start == date(2026, 12, 21)


def test_records():
    lifts = [
        lift(0, 101, 100),
        lift(1, 100, 100),  # only equal
        lift(2, 100, None),  # the first time
        lift(3, None, 90),  # not rated
        lift(29, 95, 90),
        lift(30, 90, 85),  # too long ago
    ]
    assert [r.date for r in find_records(lifts, TODAY)] == [TODAY, ago(29)]
    assert len(find_records([lift(n % 9, 101, 100) for n in range(40)], TODAY)) == 30
    assert find_records([], TODAY) == []


def test_plateau_needs_four_sessions_in_42_days():
    lifts = [lift(1, 100, 100), lift(8, 99, 100), lift(25, 100, 98), lift(41, 98, 97)]
    assert find_plateau(lifts, TODAY) == lifts[0]
    assert find_plateau(lifts[:3], TODAY) is None
    assert find_plateau([*lifts[:3], lift(42, 98, 97)], TODAY) is None
    assert find_plateau([], TODAY) is None


def test_plateau_compares_the_last_21_days_with_everything_before():
    def with_recent(best: int):
        return [lift(1, 90, 100), lift(20, best, 100), lift(21, 100, 98), lift(30, 98, None)]

    assert find_plateau(with_recent(100), TODAY).date == ago(20)
    assert find_plateau(with_recent(101), TODAY) is None
    # Nothing recent, nothing rated recently, or nothing before to compare with.
    assert find_plateau([lift(n, 100, 100) for n in (21, 22, 23, 24)], TODAY) is None
    assert find_plateau([lift(n, None, 100) for n in (1, 2, 3, 4)], TODAY) is None
    assert find_plateau([lift(n, 100, 100 if n < 4 else None) for n in (1, 2, 3, 4)], TODAY) is None


def test_plateau_picks_the_most_trained():
    few = [lift(n, 100, 100, exercise_id=1) for n in (0, 5, 10, 15)]
    many = [lift(n, 100, 100, exercise_id=2) for n in (1, 5, 10, 15, 20)]
    lifts = sorted(few + many, key=lambda item: item.date, reverse=True)
    assert find_plateau(lifts, TODAY).exercise_id == 2


def test_body_change():
    def change(*rows):
        result = body_change([Weight(ago(n), Decimal(str(kg))) for n, kg in rows])
        return result and (result.change_kg, result.change_days)

    assert change() is None
    assert change((3, 80)) == (None, None)
    assert change((0, 80), (6, 79)) == (None, None)
    assert change((0, 80), (7, 81.5)) == (-1.5, 7)
    assert change((0, 80), (10, 70), (27, 79), (40, 75), (300, 60)) == (1, 27)
    assert change((0, 80), (300, 60)) == (20, 300)
