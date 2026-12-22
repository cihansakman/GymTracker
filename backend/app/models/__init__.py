"""Database tables. API request/response shapes live in app.schemas."""

from datetime import UTC, datetime
from datetime import date as Date
from decimal import Decimal
from enum import StrEnum

from sqlalchemy import CheckConstraint, Column, DateTime, Index, Numeric, UniqueConstraint, text
from sqlalchemy.dialects.postgresql import JSONB
from sqlmodel import Field, SQLModel


class TrackingType(StrEnum):
    """Decides which inputs a set needs."""

    weight_reps = "weight_reps"
    bodyweight_reps = "bodyweight_reps"  # weight_kg optional: + added, - assisted
    duration = "duration"
    distance_duration = "distance_duration"


class Mood(StrEnum):
    strong = "strong"  # gorilla
    energetic = "energetic"  # rabbit
    calm = "calm"  # capybara
    tired = "tired"  # sloth
    sore = "sore"  # turtle
    grumpy = "grumpy"  # cat


def utcnow() -> datetime:
    return datetime.now(UTC)


def _timestamp(nullable: bool = False) -> Column:
    return Column(DateTime(timezone=True), nullable=nullable)


class User(SQLModel, table=True):
    __tablename__ = "users"

    id: int | None = Field(default=None, primary_key=True)
    email: str = Field(index=True, unique=True, max_length=255)  # stored lowercase
    hashed_password: str = Field(max_length=100)
    name: str = Field(max_length=80)
    is_admin: bool = Field(default=False)
    created_at: datetime = Field(default_factory=utcnow, sa_column=_timestamp())


class InviteCode(SQLModel, table=True):
    """Single-use signup code issued by an admin for one email address."""

    __tablename__ = "invite_codes"

    id: int | None = Field(default=None, primary_key=True)
    code: str = Field(index=True, unique=True, max_length=32)
    email: str = Field(index=True, max_length=255)  # stored lowercase
    created_by: int = Field(foreign_key="users.id")
    created_at: datetime = Field(default_factory=utcnow, sa_column=_timestamp())
    used_at: datetime | None = Field(default=None, sa_column=_timestamp(nullable=True))
    used_by: int | None = Field(default=None, foreign_key="users.id")


class WorkoutCategory(SQLModel, table=True):
    __tablename__ = "workout_categories"

    id: int | None = Field(default=None, primary_key=True)
    slug: str = Field(unique=True, max_length=40)
    name: str = Field(max_length=60)
    color_hex: str = Field(max_length=7)
    position: int = Field(default=0)


class Exercise(SQLModel, table=True):
    __tablename__ = "exercises"

    id: int | None = Field(default=None, primary_key=True)
    source_id: str | None = Field(default=None, unique=True, max_length=160)  # seed key
    user_id: int | None = Field(default=None, foreign_key="users.id", index=True)  # null = global
    name: str = Field(index=True, max_length=160)
    category_id: int | None = Field(default=None, foreign_key="workout_categories.id", index=True)
    tracking_type: str = Field(max_length=24)
    equipment: str | None = Field(default=None, max_length=40)
    primary_muscles: list[str] = Field(
        default_factory=list, sa_column=Column(JSONB, nullable=False)
    )
    secondary_muscles: list[str] = Field(
        default_factory=list, sa_column=Column(JSONB, nullable=False)
    )
    instructions: list[str] = Field(default_factory=list, sa_column=Column(JSONB, nullable=False))
    is_common: bool = Field(default=False)  # staple gym exercises, listed first


class WorkoutSession(SQLModel, table=True):
    __tablename__ = "workout_sessions"
    __table_args__ = (
        Index("ix_workout_sessions_user_date", "user_id", "date"),
        Index(
            "uq_workout_sessions_one_open",
            "user_id",
            unique=True,
            postgresql_where=text("ended_at IS NULL"),
        ),
    )

    id: int | None = Field(default=None, primary_key=True)
    user_id: int = Field(foreign_key="users.id")
    date: Date  # the user's local calendar day
    mood: str | None = Field(default=None, max_length=20)
    started_at: datetime = Field(default_factory=utcnow, sa_column=_timestamp())
    ended_at: datetime | None = Field(default=None, sa_column=_timestamp(nullable=True))
    notes: str | None = Field(default=None, max_length=2000)


class WorkoutSessionCategory(SQLModel, table=True):
    __tablename__ = "workout_session_categories"

    session_id: int = Field(foreign_key="workout_sessions.id", primary_key=True, ondelete="CASCADE")
    category_id: int = Field(foreign_key="workout_categories.id", primary_key=True)


class SessionExercise(SQLModel, table=True):
    __tablename__ = "session_exercises"

    id: int | None = Field(default=None, primary_key=True)
    session_id: int = Field(foreign_key="workout_sessions.id", index=True, ondelete="CASCADE")
    exercise_id: int = Field(foreign_key="exercises.id", index=True)
    position: int


class WorkoutSet(SQLModel, table=True):
    __tablename__ = "workout_sets"
    __table_args__ = (
        UniqueConstraint("session_exercise_id", "set_number", name="uq_workout_sets_number"),
        CheckConstraint("reps IS NULL OR reps > 0", name="ck_workout_sets_reps"),
        CheckConstraint("duration_s IS NULL OR duration_s > 0", name="ck_workout_sets_duration"),
        CheckConstraint("distance_m IS NULL OR distance_m > 0", name="ck_workout_sets_distance"),
    )

    id: int | None = Field(default=None, primary_key=True)
    session_exercise_id: int = Field(
        foreign_key="session_exercises.id", index=True, ondelete="CASCADE"
    )
    set_number: int
    weight_kg: Decimal | None = Field(default=None, sa_column=Column(Numeric(6, 2)))
    reps: int | None = None
    duration_s: int | None = None
    distance_m: int | None = None
    is_warmup: bool = Field(default=False)
    created_at: datetime = Field(default_factory=utcnow, sa_column=_timestamp())
