from datetime import date, timedelta

import pytest

from app.stats.paws import Result, Visit, rate, rate_all, to_paws
from app.stats.rules import Weight

TODAY = date(2026, 12, 23)
WEEK_1 = [(20, 12), (20, 10), (20, 8)]


def visit(
    sets, ago=0, kind="weight_reps", cut=False, equipment="barbell", id=1, live=False
) -> Visit:
    day = TODAY - timedelta(days=ago)
    return Visit(id, 7, "Lift", kind, equipment, day, cut, live, sets)


def paws(now, *earlier, body_weight=75, **values) -> int:
    past = [visit(sets, **values) for sets in earlier]
    return rate(visit(now, **values), past, body_weight).paws


@pytest.mark.parametrize(
    ("now", "before", "expected"),
    [
        ([(22.5, 10), (22.5, 8), (22.5, 8)], WEEK_1, 9),
        (WEEK_1, WEEK_1, 0),
        ([(20, 10)] * 4, [(20, 10)] * 3, 0),
        ([(20, 11)] * 3, [(20, 10)] * 3, 3),
        ([(20, 11)] * 4, [(20, 10)] * 3, 3),
        ([(20, 11)] * 3, [(20, 10)] * 4, 3),
        ([(20, 11)] * 2, [(20, 10)] * 3, 2),  # a missing set adds nothing
        ([(20, 13), (20, 10), (20, 8)], WEEK_1, 1),
        ([(20, 12), (20, 10), (20, 9)], WEEK_1, 1),
        ([(20, 12)], WEEK_1, 0),
        ([*WEEK_1, (15, 12)], WEEK_1, 0),
        ([(27.5, 3), (27.5, 2), (27.5, 2)], WEEK_1, 0),  # too few reps for the jump
        ([(10, 22)] * 3, [(10, 20)] * 3, 2),
        ([(8, 12)] * 3, [(6, 12)] * 3, 10),
        ([(20, 11), (20, 9), (20, 7)], WEEK_1, 0),  # a small dip is free
        ([(20, 10), (20, 8), (20, 6)], WEEK_1, 0),
        ([(20, 9), (20, 8), (20, 6)], WEEK_1, -1),
        ([(17.5, 10)] * 3, [(20, 10)] * 3, -8),
        ([(17.5, 10)] * 4, [(20, 10)] * 3, -8),
        ([(10, 10)] * 3, [(20, 10)] * 3, -10),
    ],
)
def test_weights(now, before, expected):
    assert paws(now, before) == expected


def test_order_of_sets_does_not_matter():
    assert paws([(22.5, 8), (22.5, 10), (22.5, 8)], WEEK_1[::-1]) == 9


def test_dumbbells_go_up_in_smaller_steps():
    sets = [(12.5, 12)], [(10, 12)]
    assert paws(*sets) > paws(*sets, equipment="dumbbell") - 1
    assert rate(visit([(8, 10)], equipment="dumbbell"), [visit([(5, 10)])], 75).paws == 10


def test_ups_and_downs_cancel_out():
    good, bad, middle = [(20, 10)] * 3, [(17.5, 10)] * 3, [(18.5, 10)] * 3
    assert paws(bad, good) == -8
    assert paws(bad, good, bad) == 0  # staying low costs nothing more
    assert paws(good, good, bad) == 8
    assert paws(middle, good, bad) == 5
    assert paws(good, good, bad, middle) == 3
    assert paws([(20, 11)] * 3, good, bad) == 10  # 8 back and 3 new, at most 10
    assert paws([(20, 11)] * 3, good, [(20, 9)] * 3) == 3


def test_lost_paws_do_not_return_by_waiting():
    history = [
        visit([(20, 10)], ago=57, id=1),
        visit([(17.5, 10)], ago=7, id=2),
        visit([(17.5, 10)], ago=0, id=3),
    ]
    results = rate_all(history, [], TODAY - timedelta(days=10))
    assert [results[id, 7].paws for id in (2, 3)] == [-8, 0]


def test_nothing_is_lost_while_the_session_runs():
    assert paws([(10, 10)], WEEK_1, live=True) == 0
    assert paws([(22.5, 10), (22.5, 8), (22.5, 8)], WEEK_1, live=True) == 9


def test_body_weight_and_time():
    assert paws([(0, 9)] * 3, [(0, 8)] * 3, kind="bodyweight_reps") == 3
    assert paws([(-15, 8)] * 3, [(-20, 8)] * 3, kind="bodyweight_reps") == 9
    assert paws([(0, 70)], [(0, 60)], kind="duration") == 4
    # Fully carried by the machine: nothing to rate
    assert rate(visit([(-80, 8)], kind="bodyweight_reps"), [], 75) is None


def test_first_time_sets_the_mark():
    assert rate(visit(WEEK_1), [], 75) == Result(0, True)
    assert rate(visit([(0, 10)]), [], 75) is None
    assert rate(visit(WEEK_1), [visit([(0, 10)])], 75) == Result(0, True)
    assert rate(visit([(0, 10)]), [visit(WEEK_1)], 75) is None


def test_cut_rewards_holding():
    assert paws(WEEK_1, WEEK_1, cut=True) == 1
    assert paws([(20, 12), (20, 10), (20, 7)], WEEK_1, cut=True) == 0
    assert paws([(10, 10)] * 3, [(20, 10)] * 3, [(10, 10)] * 3, cut=True) == 0
    assert paws(WEEK_1[:2], WEEK_1, cut=True) == 0
    assert paws([(20, 11)] * 3, [(20, 10)] * 3, cut=True) == 3


def test_rounding():
    assert [to_paws(gain) for gain in (0, 0.24, 0.25, 1.4, 2.5, 9.6, 40)] == [0, 0, 1, 1, 3, 10, 10]


def test_eight_weeks_and_only_from_a_day_on():
    history = [
        visit([(30, 10)], ago=70, id=1),
        visit([(20, 10)], ago=56, id=2),
        visit([(20, 11)], ago=0, id=3),
    ]
    assert rate_all(history, [], TODAY) == {(3, 7): Result(3, False)}
    assert rate_all(history, [], TODAY - timedelta(days=80))[2, 7] == Result(-10, False)
    gone = [visit([(20, 10)], ago=57, id=1), visit([(20, 11)], id=2)]
    assert rate_all(gone, [], TODAY) == {(2, 7): Result(0, True)}


def test_gaining_body_weight_alone_earns_nothing():
    weights = [Weight(TODAY - timedelta(days=30), 70), Weight(TODAY, 80)]
    history = [
        visit([(0, 8)], ago=20, kind="bodyweight_reps", id=1),
        visit([(0, 8)], kind="bodyweight_reps", id=2),
    ]
    assert rate_all(history, weights, TODAY) == {(2, 7): Result(0, False)}
