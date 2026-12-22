import secrets
from collections.abc import Sequence

from fastapi import APIRouter, HTTPException, status
from sqlalchemy import delete, func, update
from sqlmodel import select

from app.api.deps import DB, AdminUser
from app.core.security import hash_password
from app.models import (
    BodyMeasurement,
    Exercise,
    FavoriteExercise,
    InviteCode,
    Routine,
    User,
    WorkoutSession,
)
from app.schemas.auth import AdminUserOut, InviteIn, InviteOut, PasswordReset
from app.schemas.types import PathId

router = APIRouter(prefix="/admin", tags=["admin"])

# No look-alikes (0/O, 1/I/L), since codes may be typed on a phone. 16 of these = 79 bits.
CODE_ALPHABET = "ABCDEFGHJKMNPQRSTUVWXYZ23456789"
CODE_LENGTH = 16


@router.get("/invites", response_model=list[InviteOut])
async def list_invites(admin: AdminUser, db: DB) -> Sequence[InviteCode]:
    newest_first = (InviteCode.created_at.desc(), InviteCode.id.desc())
    return (await db.exec(select(InviteCode).order_by(*newest_first))).all()


@router.post("/invites", response_model=InviteOut, status_code=status.HTTP_201_CREATED)
async def create_invite(body: InviteIn, admin: AdminUser, db: DB) -> InviteCode:
    # Makes a double tap wait, so that the second request sees the first one's code.
    await db.exec(select(func.pg_advisory_xact_lock(func.hashtext(body.email))))
    if (await db.exec(select(User.id).where(User.email == body.email))).first() is not None:
        raise HTTPException(status.HTTP_409_CONFLICT, "This email is already registered")
    unused = select(InviteCode.id).where(
        InviteCode.email == body.email, InviteCode.used_at.is_(None)
    )
    if (await db.exec(unused)).first() is not None:
        raise HTTPException(status.HTTP_409_CONFLICT, "This email already has an unused code")
    code = "".join(secrets.choice(CODE_ALPHABET) for _ in range(CODE_LENGTH))
    invite = InviteCode(code=code, email=body.email, created_by=admin.id)
    db.add(invite)
    await db.commit()
    return invite


@router.delete("/invites/{invite_id}", status_code=status.HTTP_204_NO_CONTENT)
async def revoke_invite(invite_id: PathId, admin: AdminUser, db: DB) -> None:
    revoked = await db.exec(
        delete(InviteCode)
        .where(InviteCode.id == invite_id, InviteCode.used_at.is_(None))
        .returning(InviteCode.id)
        .execution_options(synchronize_session=False)
    )
    if revoked.scalar_one_or_none() is None:
        if await db.get(InviteCode, invite_id) is None:
            raise HTTPException(status.HTTP_404_NOT_FOUND, "Invitation not found")
        raise HTTPException(status.HTTP_409_CONFLICT, "This code has already been used")
    await db.commit()


@router.get("/users")
async def list_users(admin: AdminUser, db: DB) -> list[AdminUserOut]:
    rows = await db.exec(
        select(User, func.count(WorkoutSession.id), func.max(WorkoutSession.date))
        .join(WorkoutSession, WorkoutSession.user_id == User.id, isouter=True)
        .group_by(User.id)
        .order_by(User.created_at, User.id)
    )
    return [
        AdminUserOut(
            **user.model_dump(include={"id", "email", "name", "is_admin", "created_at"}),
            sessions=sessions,
            last_session_date=last,
        )
        for user, sessions, last in rows
    ]


@router.put("/users/{user_id}/password", status_code=status.HTTP_204_NO_CONTENT)
async def reset_password(user_id: PathId, body: PasswordReset, admin: AdminUser, db: DB) -> None:
    reset = await db.exec(
        update(User)
        .where(User.id == user_id)
        .values(
            hashed_password=await hash_password(body.new_password),
            token_version=User.token_version + 1,
        )
        .returning(User.id)
        .execution_options(synchronize_session=False)
    )
    if reset.scalar_one_or_none() is None:
        raise HTTPException(status.HTTP_404_NOT_FOUND, "User not found")
    await db.commit()


@router.delete("/users/{user_id}", status_code=status.HTTP_204_NO_CONTENT)
async def delete_user(user_id: PathId, admin: AdminUser, db: DB) -> None:
    if user_id == admin.id:
        raise HTTPException(status.HTTP_400_BAD_REQUEST, "You cannot delete yourself")
    # The lock keeps the user from adding rows while theirs are being removed.
    user = (await db.exec(select(User).where(User.id == user_id).with_for_update())).first()
    if user is None:
        raise HTTPException(status.HTTP_404_NOT_FOUND, "User not found")
    if user.is_admin:
        raise HTTPException(status.HTTP_400_BAD_REQUEST, "You cannot delete another admin")
    for statement in (
        # Deleting a session cascades to its categories, exercises and sets.
        delete(WorkoutSession).where(WorkoutSession.user_id == user_id),
        delete(BodyMeasurement).where(BodyMeasurement.user_id == user_id),
        delete(FavoriteExercise).where(FavoriteExercise.user_id == user_id),
        # Before the exercises, as routines can use private ones.
        delete(Routine).where(Routine.user_id == user_id),
        delete(Exercise).where(Exercise.user_id == user_id),
        # Invites stay as history.
        update(InviteCode).where(InviteCode.used_by == user_id).values(used_by=None),
        update(InviteCode).where(InviteCode.created_by == user_id).values(created_by=admin.id),
        delete(User).where(User.id == user_id),
    ):
        await db.exec(statement.execution_options(synchronize_session=False))
    await db.commit()
