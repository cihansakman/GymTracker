from datetime import date as Date
from typing import Literal

from app.models import Mood
from app.schemas.exercises import CategoryOut, ExerciseOut
from app.schemas.types import Output


class WeekProgress(Output):
    days_trained: int
    goal: int
    dates: list[Date]


class MonthTotals(Output):
    sessions: int
    sessions_previous: int
    calories: int | None
    calories_previous: int | None
    sets: int
    minutes: int
    paws: int
    paws_previous: int


class WeekTotals(Output):
    start: Date
    sessions: int
    calories: int | None
    sets: int
    minutes: int


class CategorySets(Output):
    category: CategoryOut
    sets: int


class RecordOut(Output):
    exercise_id: int
    name: str
    weight_kg: float
    reps: int
    e1rm_kg: float
    previous_e1rm_kg: float
    date: Date
    session_id: int


class BodyChange(Output):
    date: Date
    weight_kg: float
    change_kg: float | None
    change_days: int | None


class InsightLink(Output):
    to: Literal["start", "body", "exercise"]
    exercise_id: int | None = None


class Insight(Output):
    kind: str
    tone: Literal["praise", "nudge", "warning"]
    title: str
    text: str
    link: InsightLink | None = None


class Overview(Output):
    week: WeekProgress
    streak_weeks: int
    month: MonthTotals
    weeks: list[WeekTotals]
    categories: list[CategorySets]
    records: list[RecordOut]
    body: BodyChange | None
    total_sessions: int
    insights: list[Insight]


class BestSet(Output):
    weight_kg: float | None
    reps: int | None
    duration_s: int | None
    distance_m: int | None
    e1rm_kg: float | None
    date: Date


class ExerciseSummary(Output):
    exercise: ExerciseOut
    sessions: int
    last_date: Date
    best: BestSet | None


class ExercisePoint(Output):
    date: Date
    session_id: int
    top_weight_kg: float | None
    e1rm_kg: float | None
    reps: int
    duration_s: int | None
    distance_m: int | None
    sets: int


class ExerciseProgress(Output):
    exercise: ExerciseOut
    best: BestSet | None
    points: list[ExercisePoint]


class ExercisePaws(Output):
    exercise_id: int
    name: str
    paws: int


class RecapTotals(Output):
    days: int
    sessions: int
    sets: int
    minutes: int
    calories: int | None
    paws: int


class MoodDays(Output):
    mood: Mood
    days: int


class MonthRecap(Output):
    month: Date  # its first day
    finished: bool
    totals: RecapTotals
    previous: RecapTotals | None  # the month before, or its same days while this one runs
    moods: list[MoodDays]
    records: list[RecordOut]
    exercises: list[ExercisePaws]


class MonthPaws(Output):
    month: Date  # its first day
    paws: int
    exercises: list[ExercisePaws]
