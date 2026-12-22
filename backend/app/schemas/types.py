from decimal import Decimal
from typing import Annotated

from fastapi import Path
from pydantic import AfterValidator, BaseModel, ConfigDict, EmailStr, Field

MAX_ID = 2**31 - 1  # Postgres integer


def _no_nul(value: str) -> str:
    if "\x00" in value:
        raise ValueError("must not contain null characters")
    return value


NoNul = AfterValidator(_no_nul)  # Postgres text cannot store NUL
Text = Annotated[str, NoNul]
Id = Annotated[int, Field(ge=1, le=MAX_ID)]
PathId = Annotated[int, Path(ge=1, le=MAX_ID)]
Email = Annotated[EmailStr, AfterValidator(str.lower)]


def _measure(places: int, low: int, high: int):
    """A decimal within bounds, rounded to what its column stores."""
    step = Decimal(1).scaleb(-places)
    return Annotated[
        Decimal, Field(ge=low, le=high), AfterValidator(lambda value: value.quantize(step))
    ]


Height = _measure(1, 100, 250)
TargetWeight = _measure(2, 30, 300)
BodyWeight = _measure(2, 20, 400)
BodyFat = _measure(1, 2, 70)
Girth = _measure(1, 10, 300)


class Input(BaseModel):
    model_config = ConfigDict(str_strip_whitespace=True)


class Output(BaseModel):
    model_config = ConfigDict(from_attributes=True)
