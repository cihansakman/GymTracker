from datetime import date as Date
from typing import Annotated

from pydantic import Field, field_validator

from app.schemas.exercises import CategoryOut, ExerciseOut
from app.schemas.sessions import CategoryIds
from app.schemas.types import Id, Input, Output, Text


class RoutineExerciseIn(Input):
    exercise_id: Id
    target_sets: Annotated[int, Field(ge=1, le=20)] | None = None


class RoutineIn(Input):
    name: Annotated[Text, Field(min_length=1, max_length=60)]
    category_ids: CategoryIds
    exercises: Annotated[list[RoutineExerciseIn], Field(min_length=1, max_length=30)]

    @field_validator("exercises")
    @classmethod
    def _no_duplicates(cls, value: list[RoutineExerciseIn]) -> list[RoutineExerciseIn]:
        if len({item.exercise_id for item in value}) < len(value):
            raise ValueError("an exercise can be in a routine only once")
        return value


class RoutineExerciseOut(Output):
    exercise: ExerciseOut
    target_sets: int | None


class RoutineOut(Output):
    id: int
    name: str
    last_used_on: Date | None
    categories: list[CategoryOut]
    exercises: list[RoutineExerciseOut]
