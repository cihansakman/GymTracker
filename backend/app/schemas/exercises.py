from typing import Annotated, Self

from pydantic import Field

from app.models import Exercise, TrackingType
from app.schemas.types import Id, Input, Output, Text


class CategoryOut(Output):
    id: int
    slug: str
    name: str
    color_hex: str


class ExerciseIn(Input):
    name: Annotated[Text, Field(min_length=1, max_length=160)]
    category_id: Id | None = None
    tracking_type: TrackingType
    equipment: Annotated[Text, Field(min_length=1, max_length=40)] | None = None


class ExerciseOut(Output):
    id: int
    name: str
    category_id: int | None
    tracking_type: TrackingType
    equipment: str | None
    primary_muscles: list[str]
    secondary_muscles: list[str]
    is_common: bool
    is_favorite: bool

    @classmethod
    def of(cls, exercise: Exercise, is_favorite: bool) -> Self:
        """is_favorite depends on who asks, so it is not part of the Exercise row."""
        return cls(**exercise.model_dump(), is_favorite=is_favorite)


class ExerciseDetailOut(ExerciseOut):
    instructions: list[str]


class ExercisePage(Output):
    items: list[ExerciseOut]
    total: int
