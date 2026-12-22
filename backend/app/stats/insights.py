"""Short messages for the home page, also as pure functions. The texts are shown to users."""

from collections.abc import Mapping, Sequence
from datetime import date as Date
from decimal import Decimal

from app.models import Phase
from app.schemas.stats import Insight, InsightLink, RecordOut, WeekProgress
from app.stats.rules import Lift, Weight, closest, days_since

MAX_INSIGHTS = 4
TONES = ("warning", "nudge", "praise")
MEASURE_EVERY_DAYS = 30
MUSCLE_GROUPS = ("chest", "back", "shoulders", "arms", "legs")


def number(value: Decimal | float) -> str:
    """80.00 -> 80, 82.50 -> 82.5"""
    return f"{value:.2f}".rstrip("0").rstrip(".")


def lift_text(lift: Lift | RecordOut) -> str:
    return f"{number(lift.weight_kg)} kg x {lift.reps}"


def measure_due(last_measured: Date | None, total_sessions: int, today: Date) -> Insight | None:
    if last_measured is None:
        if total_sessions < 3:
            return None
        title = "Add your first measurement"
        text = f"{total_sessions} sessions logged! Add your weight to see how your body changes."
    else:
        days = days_since(last_measured, today)
        if days < MEASURE_EVERY_DAYS:
            return None
        title = "Time to measure"
        text = f"Your last measurement was {days} days ago. A quick update shows your progress."
    link = InsightLink(to="body")
    return Insight(kind="measure_due", tone="nudge", title=title, text=text, link=link)


def weight_trend(
    weights: Sequence[Weight], phase: str | None, phase_started_on: Date | None, today: Date
) -> Insight | None:
    """wrong_way or weight_stable. Expects newest first; compares within the phase only."""
    if phase not in (Phase.bulk, Phase.cut) or not weights:
        return None
    latest = weights[0]
    if days_since(latest.date, today) >= MEASURE_EVERY_DAYS:
        return None  # too old to say anything about now
    in_phase = [w for w in weights if phase_started_on is None or w.date >= phase_started_on]
    link = InsightLink(to="body")

    if earlier := closest(in_phase, latest, days=28, low=21, high=35):
        change = latest.weight_kg - earlier.weight_kg
        if (change if phase == Phase.cut else -change) >= 1:
            days = days_since(earlier.date, latest.date)
            direction = "up" if change > 0 else "down"
            return Insight(
                kind="wrong_way",
                tone="warning",
                title=f"Your weight is going {direction}",
                text=f"{direction.capitalize()} {number(abs(change))} kg in {days} days during "
                f"your {phase}. Worth a look at your plan, or at your phase if it changed.",
                link=link,
            )

    if earlier := closest(in_phase, latest, days=28, low=28):
        change = abs(latest.weight_kg - earlier.weight_kg)
        if change < Decimal("0.5"):
            days = days_since(earlier.date, latest.date)
            difference = f"within {number(change)} kg of" if change else "the same as"
            return Insight(
                kind="weight_stable",
                tone="nudge",
                title="Your weight is holding steady",
                text=f"{number(latest.weight_kg)} kg, {difference} {days} days earlier. "
                f"A good moment to check in on your {phase}.",
                link=link,
            )
    return None


def plateau(lift: Lift | None) -> Insight | None:
    if lift is None:
        return None
    # Dumbbells go up in steps of 2 kg, the rest by the smallest pair of plates.
    step = "2" if "dumbbell" in (lift.equipment or "").lower() else "2.5"
    return Insight(
        kind="plateau",
        tone="nudge",
        title="Ready for a small step?",
        text=f"{lift.name}: your best lately is {lift_text(lift)}. "
        f"Try +{step} kg or +1 rep next time.",
        link=InsightLink(to="exercise", exercise_id=lift.exercise_id),
    )


def neglected(last_trained: Mapping[str, tuple[str, Date]], today: Date) -> Insight | None:
    """last_trained: category slug -> (name, last date)."""
    groups = [last_trained[slug] for slug in MUSCLE_GROUPS if slug in last_trained]
    resting = [group for group in groups if 14 <= days_since(group[1], today) < 60]
    if not resting or all(days_since(day, today) >= 14 for _, day in groups):
        return None
    name, day = min(resting, key=lambda group: group[1])
    return Insight(
        kind="neglected",
        tone="nudge",
        title=f"How about some {name.lower()}?",
        text=f"You last trained {name.lower()} {days_since(day, today)} days ago. "
        "It is well rested for your next session.",
        link=InsightLink(to="start"),
    )


def inactive(last_session: Date | None, today: Date) -> Insight | None:
    if last_session is None or (days := days_since(last_session, today)) < 7:
        return None
    return Insight(
        kind="inactive",
        tone="nudge",
        title="Ready when you are",
        text=f"Your last session was {days} days ago. A short one is a great way back in.",
        link=InsightLink(to="start"),
    )


def goal_met(week: WeekProgress) -> Insight | None:
    if week.days_trained < week.goal:
        return None
    days = "1 day" if week.days_trained == 1 else f"{week.days_trained} days"
    return Insight(
        kind="goal_met",
        tone="praise",
        title="Weekly goal reached",
        text=f"{days} trained this week, with a goal of {week.goal}. Great work!",
    )


def record(records: Sequence[RecordOut], today: Date) -> Insight | None:
    """Expects newest first."""
    if not records or days_since(records[0].date, today) >= 7:
        return None
    latest = records[0]
    return Insight(
        kind="record",
        tone="praise",
        title="New record!",
        text=f"{latest.name}: {lift_text(latest)}. Your estimated max went from "
        f"{number(latest.previous_e1rm_kg)} to {number(latest.e1rm_kg)} kg.",
        link=InsightLink(to="exercise", exercise_id=latest.exercise_id),
    )


def choose(candidates: Sequence[Insight | None]) -> list[Insight]:
    """At most 4: warnings, then nudges, then praise, each in the given order."""
    found = [insight for insight in candidates if insight is not None]
    return sorted(found, key=lambda insight: TONES.index(insight.tone))[:MAX_INSIGHTS]
