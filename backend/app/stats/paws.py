"""Paws: points for getting stronger, as pure functions on plain rows.

One paw is about 1% more than the best of the last 8 weeks on the same exercise. The three best sets
count, each against the best set at the same rank, so extra sets neither help nor hurt. Paws are
always calculated from the sets and never stored, so corrections stay right.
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
MOST = 10  # per exercise and session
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


def rate(visit: Visit, earlier: Sequence[Visit], body_weight: float) -> Result | None:
    """Expects the visits of the last 8 weeks, oldest first. None when no set can be rated."""
    timed = visit.tracking_type == TrackingType.duration
    # The same body weight on both sides, so that a change in it neither gives nor takes paws.
    own = 0 if visit.tracking_type == TrackingType.weight_reps else body_weight

    def ranked(sets, limit=math.inf):
        scores = (strength(min(own + kg, limit), n, timed) for kg, n in sets if own + kg > 0)
        return sorted(scores, reverse=True)

    past = [scores for other in earlier if (scores := ranked(other.sets))]
    if not past:
        return Result(0, True) if ranked(visit.sets) else None
    # A big jump in weight with very few reps would look like strength, so it counts only in part.
    heaviest = max(own + kg for other in earlier for kg, _ in other.sets)
    step = DUMBBELL_STEP if "dumbbell" in (visit.equipment or "").lower() else STEP
    mine = ranked(visit.sets, max(heaviest + step, heaviest * 1.1))
    if not mine:
        return None

    last = past[-1][:TOP_SETS]
    marks = [max(s[rank] for s in past if len(s) > rank) for rank in range(len(last))]
    # A missing set adds nothing, so leaving out hard sets never pays.
    gains = [max(0, now / mark - 1) for now, mark in zip(mine, marks, strict=False)]
    paws = to_paws(100 * sum(gains) / len(last))
    held = len(mine) >= len(last) and all(
        now >= before - 1e-9 for now, before in zip(mine, last, strict=False)
    )
    return Result(1 if visit.cut and held and not paws else paws, False)


def rate_all(
    visits: Sequence[Visit], weights: Sequence[Weight], since: Date
) -> dict[tuple[int, int], Result]:
    """Results by session and exercise id for the visits from `since` on. Expects oldest first."""
    seen: dict[int, list[Visit]] = {}
    results = {}
    for visit in visits:
        earlier = seen.setdefault(visit.exercise_id, [])
        if visit.date >= since:
            body_weight = float(weight_on(weights, visit.date) or USUAL_BODY_WEIGHT)
            recent = [other for other in earlier if other.date >= visit.date - WINDOW]
            if result := rate(visit, recent, body_weight):
                results[visit.session_id, visit.exercise_id] = result
        earlier.append(visit)
    return results
