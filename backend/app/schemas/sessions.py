from datetime import date as Date
from datetime import datetime
from decimal import Decimal
from typing import Annotated

from pydantic import Field

from app.models import Mood
from app.schemas.exercises import CategoryOut, ExerciseOut
from app.schemas.types import Id, Input, Output, Text

CategoryIds = Annotated[list[Id], Field(min_length=1, max_length=50)]


class SessionIn(Input):
    date: Date
    mood: Mood | None = None
    category_ids: CategoryIds


class SessionPatch(Input):
    """Only the fields that were sent are changed; mood and notes can be cleared with null."""

    mood: Mood | None = None
    category_ids: CategoryIds = Field(default_factory=list)
    notes: Annotated[Text, Field(max_length=2000)] | None = None


class SessionExerciseIn(Input):
    exercise_id: Id


class SetIn(Input):
    """Bounds only; which fields are allowed depends on the exercise's tracking type."""

    weight_kg: Annotated[Decimal, Field(ge=-500, le=1500, decimal_places=2)] | None = None
    reps: Annotated[int, Field(ge=1, le=1000)] | None = None
    duration_s: Annotated[int, Field(ge=1, le=86400)] | None = None
    distance_m: Annotated[int, Field(ge=1, le=500000)] | None = None
    is_warmup: bool = False


class SetOut(Output):
    id: int
    set_number: int
    weight_kg: float | None
    reps: int | None
    duration_s: int | None
    distance_m: int | None
    is_warmup: bool


class SessionExerciseOut(Output):
    id: int
    position: int
    exercise: ExerciseOut
    sets: list[SetOut]


class SessionBase(Output):
    id: int
    date: Date
    mood: Mood | None
    started_at: datetime
    ended_at: datetime | None
    categories: list[CategoryOut]


class SessionOut(SessionBase):
    auto_end_at: datetime
    notes: str | None
    exercises: list[SessionExerciseOut]


class SessionSummaryOut(SessionBase):
    exercise_count: int
    set_count: int
