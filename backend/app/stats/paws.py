"""Paws: points for getting stronger, as pure functions on plain rows.

One paw is about 1% more than the best of the last 8 weeks on the same exercise. The three best sets
count, each against the best set at the same rank, so extra sets neither help nor hurt. Ending
clearly below that best costs paws, and coming back returns them, so the ups and downs cancel out.
Paws are always calculated from the sets and never stored, so corrections stay right.
"""

import math
from collections.abc import Sequence
from datetime import date as Date
from datetime import timedelta
from typing import NamedTuple

from app.models import TrackingType
from app.stats.rules import Weight, weight_on

WINDOW = timedelta(days=56)
TOP_SETS = 3
MOST = 10  # per exercise and session, up or down
FREE_DIP = 5  # percent below the best without losing paws, about two reps on every set
SMALLEST_GAIN = 0.25  # percent
FULL_REPS = 12  # reps above count half, as estimates get unreliable there
USUAL_BODY_WEIGHT = 70
STEP = 2.5
DUMBBELL_STEP = 2


class Visit(NamedTuple):
    """The working sets of one exercise in one session: (kg, reps), or (kg, seconds) if timed."""

    session_id: int
    exercise_id: int
    name: str
    tracking_type: str
    equipment: str | None
    date: Date
    cut: bool
    open: bool  # still running, so more sets may follow
    sets: list[tuple[float, int]]


class Result(NamedTuple):
    paws: int
    sets_mark: bool  # nothing to compare with in the last 8 weeks


def strength(load: float, amount: int, timed: bool) -> float:
    if timed:
        return load * amount**0.25
    if amount == 1:
        return load
    reps = min(amount, FULL_REPS) + max(amount - FULL_REPS, 0) / 2
    return load * (30 + reps) / 30


def to_paws(gain: float) -> int:
    gain = round(gain, 6)  # so that exactly half rounds up
    if gain < SMALLEST_GAIN:
        return 0
    return min(MOST, max(1, math.floor(gain + 0.5)))


class Level(NamedTuple):
    """How a visit compares with the best of the 8 weeks before it."""

    gain: float  # percent above, a missing set adding nothing
    missing: int  # paws that are lost while the level stays this low


def ranked(visit: Visit, own: float, limit: float = math.inf) -> list[float]:
    timed = visit.tracking_type == TrackingType.duration
    scores = (strength(min(own + kg, limit), n, timed) for kg, n in visit.sets if own + kg > 0)
    return sorted(scores, reverse=True)


def changes(mine: Sequence[float], marks: Sequence[float]) -> list[float]:
    return [100 * (now / mark - 1) for now, mark in zip(mine, marks, strict=False)]


def compare(visit: Visit, earlier: Sequence[Visit], own: float) -> Level | None:
    past = [scores for other in earlier if (scores := ranked(other, own))]
    if not past:
        return None
    # A big jump in weight with very few reps would look like strength, so it wins only in part.
    heaviest = max(own + kg for other in earlier for kg, _ in other.sets)
    step = DUMBBELL_STEP if "dumbbell" in (visit.equipment or "").lower() else STEP
    limit = max(heaviest + step, heaviest * 1.1)
    count = len(past[-1][:TOP_SETS])
    marks = [max(s[rank] for s in past if len(s) > rank) for rank in range(count)]
    return Level(
        gain=sum(max(0, percent) for percent in changes(ranked(visit, own, limit), marks)) / count,
        missing=to_paws(-sum(changes(ranked(visit, own), marks)) / count - FREE_DIP),
    )


def recent(visits: Sequence[Visit], day: Date) -> list[Visit]:
    return [visit for visit in visits if visit.date >= day - WINDOW]


def rate(visit: Visit, before: Sequence[Visit], body_weight: float) -> Result | None:
    """`before` are the earlier visits, oldest first. None when no set can be rated."""
    # The same body weight on both sides, so that a change in it neither gives nor takes paws.
    own = 0 if visit.tracking_type == TrackingType.weight_reps else body_weight
    mine = ranked(visit, own)
    if not mine:
        return None
    rated = [other for other in before if ranked(other, own)]
    level = compare(visit, recent(rated, visit.date), own)
    if level is None:
        return Result(0, True)

    last = rated[-1]
    was = compare(last, recent(rated[:-1], last.date), own)
    owed = was.missing if was else 0
    last_scores = ranked(last, own)[:TOP_SETS]
    if level.missing > owed:
        paws = owed - level.missing
    else:
        # Never more than what was better than last time: lost paws do not return just because an
        # old best is out of the 8 weeks.
        better = sum(max(0, percent) for percent in changes(mine, last_scores)) / len(last_scores)
        new = 0 if level.missing else to_paws(level.gain)
        paws = min(owed - level.missing + new, to_paws(better))
    held = len(mine) >= len(last_scores) and all(
        now >= then - 1e-9 for now, then in zip(mine, last_scores, strict=False)
    )
    if visit.cut and held and not paws and not level.missing:
        paws = 1
    return Result(max(0, paws) if visit.open else paws, False)


def rate_all(
    visits: Sequence[Visit], weights: Sequence[Weight], since: Date
) -> dict[tuple[int, int], Result]:
    """Results by session and exercise id for the visits from `since` on.

    Expects oldest first, from twice the 8 weeks before `since` on: the last visit is compared too.
    """
    seen: dict[int, list[Visit]] = {}
    results = {}
    for visit in visits:
        before = seen.setdefault(visit.exercise_id, [])
        if visit.date >= since:
            body_weight = float(weight_on(weights, visit.date) or USUAL_BODY_WEIGHT)
            if result := rate(visit, before, body_weight):
                results[visit.session_id, visit.exercise_id] = result
        before.append(visit)
    return results
