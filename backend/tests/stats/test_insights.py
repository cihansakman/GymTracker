from datetime import date, timedelta
from decimal import Decimal

import pytest

from app.schemas.stats import Insight, RecordOut, WeekProgress
from app.stats import insights
from app.stats.rules import Lift, Weight

TODAY = date(2026, 12, 23)


def ago(days: int) -> date:
    return TODAY - timedelta(days=days)


def trend(phase, *rows, started=None) -> str | None:
    """rows: (days ago, kg), newest first."""
    weights = [Weight(ago(days), Decimal(str(kg))) for days, kg in rows]
    insight = insights.weight_trend(weights, phase, started, TODAY)
    return insight and insight.kind


def test_measure_due():
    assert insights.measure_due(None, 2, TODAY) is None
    first = insights.measure_due(None, 3, TODAY)
    assert (first.kind, first.tone, first.link.to) == ("measure_due", "nudge", "body")
    assert "3 sessions" in first.text
    assert insights.measure_due(ago(29), 99, TODAY) is None
    assert "30 days ago" in insights.measure_due(ago(30), 0, TODAY).text


def test_weight_stable():
    assert trend("bulk", (0, 80.4), (28, 80)) == "weight_stable"
    assert trend("cut", (0, 80), (28, 80)) == "weight_stable"
    assert trend("bulk", (0, 80.5), (28, 80)) is None
    assert trend("bulk", (0, 80.4), (27, 80)) is None
    assert trend("maintain", (0, 80), (28, 80)) is None
    assert trend(None, (0, 80), (28, 80)) is None
    assert trend("bulk") is None
    # Only within the phase, and only with a recent weight.
    assert trend("bulk", (0, 80), (28, 80), started=ago(28)) == "weight_stable"
    assert trend("bulk", (0, 80), (28, 80), started=ago(27)) is None
    assert trend("bulk", (29, 80), (60, 80)) == "weight_stable"
    assert trend("bulk", (30, 80), (60, 80)) is None


def test_wrong_way():
    assert trend("cut", (0, 81), (28, 80)) == "wrong_way"
    assert trend("cut", (0, 80.99), (28, 80)) is None
    assert trend("cut", (0, 79), (28, 80)) is None
    assert trend("bulk", (0, 79), (28, 80)) == "wrong_way"
    assert trend("bulk", (0, 81), (28, 80)) is None
    assert trend("maintain", (0, 90), (28, 80)) is None
    # "28 or so days" is 21 to 35.
    for days, expected in ((20, None), (21, "wrong_way"), (35, "wrong_way"), (36, None)):
        assert trend("cut", (0, 82), (days, 80)) == expected, days
    assert trend("cut", (0, 82), (28, 80), started=ago(27)) is None


@pytest.mark.parametrize(
    "phase, now, text",
    [
        ("cut", "81.4", "Up 1.4 kg in 28 days during your cut."),
        ("bulk", "78", "Down 2 kg in 28 days during your bulk."),
        ("bulk", "80.3", "80.3 kg, within 0.3 kg of 28 days earlier."),
        ("bulk", "80", "80 kg, the same as 28 days earlier."),
    ],
)
def test_weight_texts(phase, now, text):
    weights = [Weight(TODAY, Decimal(now)), Weight(ago(28), Decimal(80))]
    assert insights.weight_trend(weights, phase, None, TODAY).text.startswith(text)


def test_plateau():
    assert insights.plateau(None) is None
    lift = Lift(7, "Squat", 1, TODAY, Decimal("82.50"), 5, Decimal(96), Decimal(96))
    insight = insights.plateau(lift)
    assert insight.text.startswith("Squat: your best lately is 82.5 kg x 5. Try +2.5 kg")
    dumbbell = insights.plateau(lift._replace(equipment="dumbbell"))
    assert "Try +2 kg or" in dumbbell.text
    assert (insight.link.to, insight.link.exercise_id) == ("exercise", 7)


def test_neglected():
    def kind(**days):
        trained = {slug: (slug.title(), ago(n)) for slug, n in days.items()}
        insight = insights.neglected(trained, TODAY)
        return insight and insight.title

    assert kind(chest=14, back=13) == "How about some chest?"
    assert kind(chest=13, back=0) is None
    assert kind(chest=59, back=0) == "How about some chest?"
    assert kind(chest=60, back=0) is None
    assert kind(chest=14, back=14) is None  # nothing else was trained either
    assert kind(chest=14, core=0) is None  # core is not one of the groups
    assert kind(core=30, back=0) is None
    assert kind(chest=20, legs=30, back=0) == "How about some legs?"
    assert kind() is None


def test_inactive():
    assert insights.inactive(None, TODAY) is None
    assert insights.inactive(ago(6), TODAY) is None
    assert "7 days ago" in insights.inactive(ago(7), TODAY).text


def test_goal_met():
    def text(trained: int, goal: int):
        insight = insights.goal_met(WeekProgress(days_trained=trained, goal=goal, dates=[]))
        return insight and insight.text

    assert text(2, 3) is None
    assert text(3, 3).startswith("3 days trained this week")
    assert text(1, 1).startswith("1 day trained")


def test_record():
    def build(days: int):
        return RecordOut(
            exercise_id=7, name="Squat", weight_kg=100, reps=3, e1rm_kg=110,
            previous_e1rm_kg=106.67, date=ago(days), session_id=1,
        )  # fmt: skip

    assert insights.record([], TODAY) is None
    assert insights.record([build(7)], TODAY) is None
    insight = insights.record([build(6), build(7)], TODAY)
    assert insight.text == "Squat: 100 kg x 3. Your estimated max went from 106.67 to 110 kg."
    assert insight.link.exercise_id == 7


def test_order_and_limit():
    def make(kind: str, tone: str) -> Insight:
        return Insight(kind=kind, tone=tone, title="", text="")

    candidates = [
        make("a", "praise"),
        make("b", "nudge"),
        None,
        make("c", "nudge"),
        make("d", "warning"),
        make("e", "nudge"),
        make("f", "nudge"),
    ]
    assert [i.kind for i in insights.choose(candidates)] == ["d", "b", "c", "e"]
    assert insights.choose([None]) == []
