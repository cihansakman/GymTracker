from datetime import date as Date
from datetime import datetime
from typing import Annotated

from pydantic import AfterValidator, BaseModel, Field, StringConstraints

from app.core.security import PASSWORD_MAX_BYTES
from app.models import Phase, Theme
from app.schemas.types import Email, Height, Input, NoNul, Output, TargetWeight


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


Name = Annotated[str, StringConstraints(strip_whitespace=True, min_length=1, max_length=80), NoNul]


class NewUser(BaseModel):
    email: Email
    name: Name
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
    height_cm: float | None
    phase: Phase | None
    phase_started_on: Date | None
    target_weight_kg: float | None
    weekly_goal: int
    theme: Theme


class ProfilePatch(BaseModel):
    """Only the fields that were sent are changed; name, weekly_goal and theme cannot be null."""

    name: Name = ""
    height_cm: Height | None = None
    phase: Phase | None = None
    phase_started_on: Date | None = None
    target_weight_kg: TargetWeight | None = None
    weekly_goal: Annotated[int, Field(ge=1, le=7)] = 3
    theme: Theme = Theme.crimson


class PasswordChange(BaseModel):
    current_password: Annotated[str, Field(max_length=1000)]
    new_password: NewPassword


class PasswordReset(BaseModel):
    new_password: NewPassword


class AdminUserOut(Output):
    id: int
    email: str
    name: str
    is_admin: bool
    created_at: datetime
    sessions: int
    last_session_date: Date | None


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
