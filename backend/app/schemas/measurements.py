from datetime import date as Date
from typing import Annotated

from pydantic import Field

from app.schemas.types import BodyFat, BodyWeight, Girth, Input, Output, Text


class MeasurementIn(Input):
    """Only the fields that were sent are saved; null clears a value."""

    weight_kg: BodyWeight | None = None
    body_fat_pct: BodyFat | None = None
    chest_cm: Girth | None = None
    waist_cm: Girth | None = None
    hips_cm: Girth | None = None
    shoulders_cm: Girth | None = None
    arms_cm: Girth | None = None
    thighs_cm: Girth | None = None
    notes: Annotated[Text, Field(max_length=500)] | None = None


class MeasurementOut(Output):
    id: int
    date: Date
    weight_kg: float | None
    body_fat_pct: float | None
    chest_cm: float | None
    waist_cm: float | None
    hips_cm: float | None
    shoulders_cm: float | None
    arms_cm: float | None
    thighs_cm: float | None
    notes: str | None
