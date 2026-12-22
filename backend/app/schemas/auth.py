from datetime import datetime
from typing import Annotated

from pydantic import AfterValidator, BaseModel, Field, StringConstraints

from app.core.security import PASSWORD_MAX_BYTES
from app.schemas.types import Email, Input, NoNul, Output


def _fits_bcrypt(value: str) -> str:
    if len(value.encode()) > PASSWORD_MAX_BYTES:
        raise ValueError(f"must be at most {PASSWORD_MAX_BYTES} bytes")
    return value


NewPassword = Annotated[
    str,
    Field(min_length=8),
    NoNul,
    AfterValidator(_fits_bcrypt),
]


class NewUser(BaseModel):
    email: Email
    name: Annotated[
        str, StringConstraints(strip_whitespace=True, min_length=1, max_length=80), NoNul
    ]
    password: NewPassword


class SignupRequest(NewUser):
    invite_code: Annotated[
        str, StringConstraints(strip_whitespace=True, to_upper=True, max_length=100), NoNul
    ]


class LoginRequest(BaseModel):
    email: Email
    password: Annotated[str, Field(max_length=1000)]


class UserOut(Output):
    id: int
    email: str
    name: str
    is_admin: bool


class TokenOut(BaseModel):
    access_token: str
    token_type: str = "bearer"
    user: UserOut


class InviteIn(Input):
    email: Email


class InviteOut(Output):
    id: int
    code: str
    email: str
    created_at: datetime
    used_at: datetime | None
