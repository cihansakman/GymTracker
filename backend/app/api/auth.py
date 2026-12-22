from fastapi import APIRouter, HTTPException, Request, status
from sqlalchemy import update
from sqlalchemy.exc import IntegrityError
from sqlmodel import select

from app.api.deps import DB, CurrentUser, invalid, limiter
from app.core.security import create_access_token, hash_password, verify_password
from app.models import InviteCode, User, utcnow
from app.schemas.auth import (
    LoginRequest,
    PasswordChange,
    ProfilePatch,
    SignupRequest,
    TokenOut,
    UserOut,
)

router = APIRouter(prefix="/auth", tags=["auth"])


def _token_for(user: User) -> TokenOut:
    return TokenOut(
        access_token=create_access_token(user.id, user.token_version),
        user=UserOut.model_validate(user),
    )


@router.post("/signup", status_code=status.HTTP_201_CREATED)
@limiter.limit("5/minute")
async def signup(request: Request, body: SignupRequest, db: DB) -> TokenOut:
    # The conditional update claims the code atomically: a concurrent signup waits for this
    # row and then no longer matches. Any failure below rolls the claim back.
    claimed = await db.exec(
        update(InviteCode)
        .where(
            InviteCode.code == body.invite_code,
            InviteCode.email == body.email,
            InviteCode.used_at.is_(None),
        )
        .values(used_at=utcnow())
        .returning(InviteCode.id)
        .execution_options(synchronize_session=False)
    )
    invite_id = claimed.scalar_one_or_none()
    if invite_id is None:
        raise HTTPException(status.HTTP_403_FORBIDDEN, "Invalid invitation code for this email")

    email_taken = HTTPException(status.HTTP_409_CONFLICT, "Email already registered")
    if (await db.exec(select(User.id).where(User.email == body.email))).first() is not None:
        raise email_taken

    user = User(
        email=body.email, name=body.name, hashed_password=await hash_password(body.password)
    )
    db.add(user)
    try:
        await db.flush()
    except IntegrityError as error:
        raise email_taken from error
    await db.exec(
        update(InviteCode)
        .where(InviteCode.id == invite_id)
        .values(used_by=user.id)
        .execution_options(synchronize_session=False)
    )
    await db.commit()
    return _token_for(user)


@router.post("/login")
@limiter.limit("10/minute")
async def login(request: Request, body: LoginRequest, db: DB) -> TokenOut:
    user = (await db.exec(select(User).where(User.email == body.email))).first()
    if not await verify_password(body.password, user.hashed_password if user else None):
        raise HTTPException(status.HTTP_401_UNAUTHORIZED, "Incorrect email or password")
    return _token_for(user)


@router.get("/me", response_model=UserOut)
async def me(user: CurrentUser) -> User:
    return user


@router.patch("/me", response_model=UserOut)
async def update_me(body: ProfilePatch, user: CurrentUser, db: DB) -> User:
    changes = body.model_dump(exclude_unset=True)
    phase = changes.get("phase", user.phase)
    if "phase" in changes and phase is None:
        changes["phase_started_on"] = None
    elif phase is None and changes.get("phase_started_on"):
        raise invalid(("body", "phase_started_on"), "Choose a phase first")
    elif phase != user.phase:
        changes.setdefault("phase_started_on", utcnow().date())
    for field, value in changes.items():
        setattr(user, field, value)
    await db.commit()
    return user


@router.put("/password")
@limiter.limit("10/minute")
async def change_password(
    request: Request, body: PasswordChange, user: CurrentUser, db: DB
) -> TokenOut:
    wrong = HTTPException(status.HTTP_400_BAD_REQUEST, "The current password is incorrect")
    if not await verify_password(body.current_password, user.hashed_password):
        raise wrong
    # Matching the verified hash stops this from undoing a reset that happened meanwhile.
    changed = await db.exec(
        update(User)
        .where(User.id == user.id, User.hashed_password == user.hashed_password)
        .values(
            hashed_password=await hash_password(body.new_password),
            token_version=User.token_version + 1,
        )
        .returning(User.token_version)
        .execution_options(synchronize_session=False)
    )
    version = changed.scalar_one_or_none()
    if version is None:
        raise wrong
    await db.commit()
    return TokenOut(
        access_token=create_access_token(user.id, version), user=UserOut.model_validate(user)
    )
