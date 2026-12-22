import secrets
from collections.abc import Sequence
from typing import Annotated

from fastapi import APIRouter, HTTPException, Path, status
from sqlalchemy import delete, func
from sqlmodel import select

from app.api.deps import DB, AdminUser
from app.models import InviteCode, User
from app.schemas.auth import InviteIn, InviteOut
from app.schemas.types import MAX_ID

router = APIRouter(prefix="/admin/invites", tags=["admin"])

# No look-alikes (0/O, 1/I/L), since codes may be typed on a phone. 16 of these = 79 bits.
CODE_ALPHABET = "ABCDEFGHJKMNPQRSTUVWXYZ23456789"
CODE_LENGTH = 16


@router.get("", response_model=list[InviteOut])
async def list_invites(admin: AdminUser, db: DB) -> Sequence[InviteCode]:
    newest_first = (InviteCode.created_at.desc(), InviteCode.id.desc())
    return (await db.exec(select(InviteCode).order_by(*newest_first))).all()


@router.post("", response_model=InviteOut, status_code=status.HTTP_201_CREATED)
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


@router.delete("/{invite_id}", status_code=status.HTTP_204_NO_CONTENT)
async def revoke_invite(
    invite_id: Annotated[int, Path(ge=1, le=MAX_ID)], admin: AdminUser, db: DB
) -> None:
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
