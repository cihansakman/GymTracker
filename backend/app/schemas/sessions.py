from datetime import date as Date
from datetime import datetime
from decimal import Decimal
from typing import Annotated, Self

from pydantic import AwareDatetime, Field, model_validator

from app.models import Mood
from app.schemas.exercises import CategoryOut, ExerciseOut
from app.schemas.stats import BestSet
from app.schemas.types import Id, Input, Output, Text

CategoryIds = Annotated[list[Id], Field(min_length=1, max_length=50)]


class SessionIn(Input):
    date: Date
    mood: Mood | None = None
    category_ids: CategoryIds | None = None
    routine_id: Id | None = None

    @model_validator(mode="after")
    def _needs_a_plan(self) -> Self:
        if self.category_ids is None and self.routine_id is None:
            raise ValueError("choose a category or a routine")
        return self


class PastSessionIn(SessionIn):
    started_at: AwareDatetime
    ended_at: AwareDatetime


class SessionPatch(Input):
    """Only the fields that were sent are changed; mood and notes can be cleared with null."""

    mood: Mood | None = None
    category_ids: CategoryIds = Field(default_factory=list)
    notes: Annotated[Text, Field(max_length=2000)] | None = None


class SessionExerciseIn(Input):
    exercise_id: Id


class OrderIn(Input):
    entry_ids: Annotated[list[Id], Field(min_length=1, max_length=200)]


class SwapIn(Input):
    """What happens with sets that are already logged is up to move_sets, see swap_exercise."""

    exercise_id: Id
    move_sets: bool = False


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


class PreviousOut(Output):
    session_id: int
    date: Date
    sets: list[SetOut]


class SessionExerciseOut(Output):
    id: int
    position: int
    target_sets: int | None
    exercise: ExerciseOut
    sets: list[SetOut]
    previous: PreviousOut | None
    best: BestSet | None
    paws: int
    sets_mark: bool


class SessionBase(Output):
    id: int
    date: Date
    mood: Mood | None
    started_at: datetime
    ended_at: datetime | None
    categories: list[CategoryOut]


class SessionOut(SessionBase):
    auto_end_at: datetime
    arranged: bool
    calories: int | None
    notes: str | None
    exercises: list[SessionExerciseOut]


class SessionSummaryOut(SessionBase):
    exercise_count: int
    set_count: int
    paws: int
