from typing import Annotated

from pydantic import AfterValidator, BaseModel, ConfigDict, EmailStr, Field

MAX_ID = 2**31 - 1  # Postgres integer


def _no_nul(value: str) -> str:
    if "\x00" in value:
        raise ValueError("must not contain null characters")
    return value


NoNul = AfterValidator(_no_nul)  # Postgres text cannot store NUL
Text = Annotated[str, NoNul]
Id = Annotated[int, Field(ge=1, le=MAX_ID)]
Email = Annotated[EmailStr, AfterValidator(str.lower)]


class Input(BaseModel):
    model_config = ConfigDict(str_strip_whitespace=True)


class Output(BaseModel):
    model_config = ConfigDict(from_attributes=True)
