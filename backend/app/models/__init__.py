"""Database tables. API request/response shapes live in app.schemas."""

from datetime import UTC, datetime
from datetime import date as Date
from decimal import Decimal
from enum import StrEnum

from sqlalchemy import (
    CheckConstraint,
    Column,
    DateTime,
    Index,
    Numeric,
    UniqueConstraint,
    false,
    text,
)
from sqlalchemy.dialects.postgresql import JSONB
from sqlmodel import Field, SQLModel


class TrackingType(StrEnum):
    """Decides which inputs a set needs."""

    weight_reps = "weight_reps"
    bodyweight_reps = "bodyweight_reps"  # weight_kg optional: + added, - assisted
    duration = "duration"
    distance_duration = "distance_duration"


class Phase(StrEnum):
    bulk = "bulk"
    cut = "cut"
    maintain = "maintain"


class Theme(StrEnum):
    crimson = "crimson"
    terracotta = "terracotta"
    rose = "rose"
    plum = "plum"
    ocean = "ocean"
    cocoa = "cocoa"


class Mood(StrEnum):
    beast = "beast"  # raven
    strong = "strong"  # gorilla
    energetic = "energetic"  # rabbit
    calm = "calm"  # capybara
    tired = "tired"  # sloth
    sore = "sore"  # turtle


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
    token_version: int = Field(default=0, sa_column_kwargs={"server_default": "0"})  # see security
    height_cm: Decimal | None = Field(default=None, sa_column=Column(Numeric(4, 1)))
    phase: str | None = Field(default=None, max_length=20)
    phase_started_on: Date | None = None
    target_weight_kg: Decimal | None = Field(default=None, sa_column=Column(Numeric(5, 2)))
    weekly_goal: int = Field(default=3, sa_column_kwargs={"server_default": "3"})  # training days
    theme: str = Field(
        default="crimson", max_length=20, sa_column_kwargs={"server_default": "crimson"}
    )
    created_at: datetime = Field(default_factory=utcnow, sa_column=_timestamp())


class BodyMeasurement(SQLModel, table=True):
    """One row per user and day. Every value is optional."""

    __tablename__ = "body_measurements"
    __table_args__ = (UniqueConstraint("user_id", "date", name="uq_body_measurements_day"),)

    id: int | None = Field(default=None, primary_key=True)
    user_id: int = Field(foreign_key="users.id")
    date: Date
    weight_kg: Decimal | None = Field(default=None, sa_column=Column(Numeric(5, 2)))
    body_fat_pct: Decimal | None = Field(default=None, sa_column=Column(Numeric(3, 1)))
    chest_cm: Decimal | None = Field(default=None, sa_column=Column(Numeric(4, 1)))
    waist_cm: Decimal | None = Field(default=None, sa_column=Column(Numeric(4, 1)))
    hips_cm: Decimal | None = Field(default=None, sa_column=Column(Numeric(4, 1)))
    shoulders_cm: Decimal | None = Field(default=None, sa_column=Column(Numeric(4, 1)))
    arms_cm: Decimal | None = Field(default=None, sa_column=Column(Numeric(4, 1)))
    thighs_cm: Decimal | None = Field(default=None, sa_column=Column(Numeric(4, 1)))
    notes: str | None = Field(default=None, max_length=500)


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


class FavoriteExercise(SQLModel, table=True):
    __tablename__ = "favorite_exercises"

    user_id: int = Field(foreign_key="users.id", primary_key=True)
    exercise_id: int = Field(foreign_key="exercises.id", primary_key=True, ondelete="CASCADE")


class Routine(SQLModel, table=True):
    """A saved workout plan. Starting it copies its exercises into a new session."""

    __tablename__ = "routines"

    id: int | None = Field(default=None, primary_key=True)
    user_id: int = Field(foreign_key="users.id", index=True)
    name: str = Field(max_length=60)
    last_used_on: Date | None = None
    created_at: datetime = Field(default_factory=utcnow, sa_column=_timestamp())


class RoutineCategory(SQLModel, table=True):
    __tablename__ = "routine_categories"

    routine_id: int = Field(foreign_key="routines.id", primary_key=True, ondelete="CASCADE")
    category_id: int = Field(foreign_key="workout_categories.id", primary_key=True)


class RoutineExercise(SQLModel, table=True):
    __tablename__ = "routine_exercises"

    id: int | None = Field(default=None, primary_key=True)
    routine_id: int = Field(foreign_key="routines.id", index=True, ondelete="CASCADE")
    exercise_id: int = Field(foreign_key="exercises.id")
    position: int
    target_sets: int | None = None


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
    phase: str | None = Field(default=None, max_length=20)  # the user's phase on that day
    started_at: datetime = Field(default_factory=utcnow, sa_column=_timestamp())
    ended_at: datetime | None = Field(default=None, sa_column=_timestamp(nullable=True))
    # Once the user moved an exercise, positions are the order to show. Before, that is up to the app.
    arranged: bool = Field(default=False, sa_column_kwargs={"server_default": false()})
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
    target_sets: int | None = None  # copied from the routine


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


class SeedState(SQLModel, table=True):
    """One row: which version of the default data is loaded, so that a start can skip it."""

    __tablename__ = "seed_state"

    id: int = Field(default=1, primary_key=True)
    fingerprint: str = Field(max_length=64)
