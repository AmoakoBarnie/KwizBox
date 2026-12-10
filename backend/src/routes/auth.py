"""Auth + user routes: register, login, guest, profile, account deletion."""
import logging

from fastapi import APIRouter, Depends, HTTPException, status, Request
from fastapi.responses import JSONResponse
from fastapi.encoders import jsonable_encoder
from sqlalchemy.orm import Session
from sqlalchemy import func
from pydantic import BaseModel, Field
from typing import Optional
from datetime import datetime, timezone, timedelta

from ..database import get_db
from ..rate_limit import limiter
from ..models import User, AdminUser, QuizSession, TopicProgress, SubjectProgress, UserQuestionSeen, LeaderboardPeriod, ChallengeSession, Challenge, SchoolCode
from ..auth import hash_password, verify_password, create_token, get_current_user
from ..progress import build_progress
from ..schemas import (
    RegisterRequest, LoginRequest, GuestRequest, TokenResponse, PublicUser,
)

router = APIRouter(prefix="/auth", tags=["auth"])
logger = logging.getLogger(__name__)


def _client_ip(request: Request) -> str:
    """Extract client IP from request, accounting for proxies."""
    if request and request.client:
        return request.client.host
    return "0.0.0.0"


def to_public(user: User, db=None) -> PublicUser:
    progress = None
    if db is not None:
        try:
            progress = build_progress(db, user)
        except Exception:
            progress = None
    return PublicUser(
        id=user.id,
        nickname=user.nickname,
        class_level=user.class_level,
        school_code=user.school_code,
        is_guest=user.is_guest,
        age=user.age,
        gender=user.gender,
        lifetime_score=user.lifetime_score or 0,
        total_questions=user.total_questions or 0,
        total_correct=user.total_correct or 0,
        current_streak=user.current_streak or 0,
        longest_streak=user.longest_streak or 0,
        progress=progress,
        avatar={
            "skin": getattr(user, "avatar_skin", "warm") or "warm",
            "hat": getattr(user, "avatar_hat", "none") or "none",
            "accessory": getattr(user, "avatar_accessory", "none") or "none",
            "gender": getattr(user, "avatar_gender", "male") or "male",
        },
    )


@router.post("/register")
@limiter.limit("10/minute")
def register(request: Request, body: RegisterRequest, db: Session = Depends(get_db)):
    existing = db.query(User).filter(
        User.nickname == body.nickname, User.is_guest.is_(False)
    ).first()
    if existing:
        raise HTTPException(status_code=status.HTTP_409_CONFLICT, detail="Nickname already taken")
    user = User(
        nickname=body.nickname,
        class_level=body.class_level,
        school_code=body.school_code,
        is_guest=False,
        password_hash=hash_password(body.password),
        age=body.age,
        gender=body.gender,
        last_ip=_client_ip(request),
    )
    db.add(user)
    db.commit()
    db.refresh(user)
    return _token_response(create_token(user.id), to_public(user, db))


@router.post("/login")
@limiter.limit("15/minute")
def login(request: Request, body: LoginRequest, db: Session = Depends(get_db)):
    user = db.query(User).filter(
        User.nickname == body.nickname, User.is_active.is_(True), User.is_guest.is_(False)
    ).first()
    if user and user.password_hash and verify_password(body.password, user.password_hash):
        from ..auth import create_token as mk_token
        user.last_ip = _client_ip(request)
        user.last_login = datetime.now(timezone.utc)
        db.commit()
        return _token_response(mk_token(user.id), to_public(user, db))
    raise HTTPException(status_code=status.HTTP_401_UNAUTHORIZED, detail="Invalid nickname or password")


@router.post("/guest")
@limiter.limit("20/minute")
def guest(request: Request, body: GuestRequest, db: Session = Depends(get_db)):
    user = User(
        nickname=body.nickname or "Guest",
        class_level=body.class_level,
        school_code=body.school_code,
        is_guest=True,
        is_active=True,
        age=body.age,
        gender=body.gender,
        last_ip=_client_ip(request),
    )
    db.add(user)
    db.commit()
    db.refresh(user)
    return _token_response(create_token(user.id, is_guest=True), to_public(user, db))


@router.get("/me", response_model=PublicUser)
def me(user: User = Depends(get_current_user), db: Session = Depends(get_db)):
    return to_public(user, db)


class AvatarUpdateRequest(BaseModel):
    skin: Optional[str] = None
    hat: Optional[str] = None
    accessory: Optional[str] = None
    gender: Optional[str] = None


VALID_AVATAR_SKINS = {"warm", "deep", "light", "cool"}
VALID_AVATAR_HATS = {"none", "kente_cap", "school_cap", "beanie", "sun_hat"}
VALID_AVATAR_ACCESSORIES = {"none", "glasses", "watch", "necklace", "school_bag", "bow_tie"}
VALID_AVATAR_GENDERS = {"male", "female"}


def _validate_avatar(field, value, valid_set, default):
    if value is None:
        return default
    if value not in valid_set:
        raise HTTPException(
            status_code=status.HTTP_400_BAD_REQUEST,
            detail=f"Invalid {field} '{value}'. Must be one of: {', '.join(sorted(valid_set))}"
        )
    return value


@router.patch("/me/avatar", response_model=PublicUser)
def update_avatar(body: AvatarUpdateRequest, user: User = Depends(get_current_user), db: Session = Depends(get_db)):
    if body.skin is not None or body.hat is not None or body.accessory is not None or body.gender is not None:
        user.avatar_skin = _validate_avatar("skin", body.skin, VALID_AVATAR_SKINS, user.avatar_skin)
        user.avatar_hat = _validate_avatar("hat", body.hat, VALID_AVATAR_HATS, user.avatar_hat)
        user.avatar_accessory = _validate_avatar("accessory", body.accessory, VALID_AVATAR_ACCESSORIES, user.avatar_accessory)
        user.avatar_gender = _validate_avatar("gender", body.gender, VALID_AVATAR_GENDERS, user.avatar_gender)
        db.add(user)
        db.commit()
        db.refresh(user)
    return to_public(user, db)


def _token_response(token: str, user) -> JSONResponse:
    """Return a JSON response carrying the JWT in an HttpOnly, Secure, SameSite cookie."""
    response = JSONResponse(
        content=jsonable_encoder({"detail": "ok", "user": user})
    )
    response.set_cookie(
        key="kwizbox_access",
        value=token,
        httponly=True,
        secure=True,
        samesite="strict",
        max_age=60 * 60 * 24 * 30,
        path="/",
    )
    return response


# ============ PASSWORD CHANGE ============
class PasswordChangeRequest(BaseModel):
    current_password: str
    new_password: str = Field(min_length=6, max_length=100)


@router.put("/me/password")
def change_password(
    body: PasswordChangeRequest,
    user: User = Depends(get_current_user),
    db: Session = Depends(get_db),
):
    """Allow a logged-in user to change their password (requires current password)."""
    if user.is_guest:
        raise HTTPException(status_code=status.HTTP_400_BAD_REQUEST, detail="Guest accounts cannot change password")
    if not user.password_hash:
        raise HTTPException(status_code=status.HTTP_400_BAD_REQUEST, detail="No password set for this account")
    if not verify_password(body.current_password, user.password_hash):
        raise HTTPException(status_code=status.HTTP_401_UNAUTHORIZED, detail="Current password is incorrect")
    user.password_hash = hash_password(body.new_password)
    db.commit()
    return {"detail": "Password updated successfully"}


# ============ ACCOUNT DELETION ============
class DeleteAccountRequest(BaseModel):
    # Optional because guest accounts have no password: the route skips the
    # password check for them, so requiring the field here would make guest
    # self-deletion impossible (it returned 422 instead of 204).
    password: Optional[str] = None


@router.delete("/me", status_code=status.HTTP_204_NO_CONTENT)
def delete_account(
    body: DeleteAccountRequest,
    user: User = Depends(get_current_user),
    db: Session = Depends(get_db),
):
    """Delete the current user's account and all associated data."""
    if user.is_guest:
        # Guest accounts: no password check needed, just delete
        pass
    else:
        if not user.password_hash:
            raise HTTPException(status_code=status.HTTP_400_BAD_REQUEST, detail="No password set for this account")
        if not body.password or not verify_password(body.password, user.password_hash):
            raise HTTPException(status_code=status.HTTP_401_UNAUTHORIZED, detail="Password is incorrect")

    # Delete related data explicitly. SQLite has foreign-key enforcement
    # disabled by default, so every dependent row is removed in this same
    # transaction instead of relying on a database cascade.
    try:
        challenge_codes = [
            row[0]
            for row in db.query(Challenge.code)
            .filter(Challenge.creator_id == user.id)
            .all()
        ]
        if challenge_codes:
            db.query(ChallengeSession).filter(
                ChallengeSession.challenge_code.in_(challenge_codes)
            ).delete(synchronize_session=False)
        db.query(ChallengeSession).filter(
            ChallengeSession.player_id == user.id
        ).delete(synchronize_session=False)
        db.query(Challenge).filter(Challenge.creator_id == user.id).delete(synchronize_session=False)
        # School codes are shared resources; detach them from the departing user.
        db.query(SchoolCode).filter(SchoolCode.created_by == user.id).update(
            {SchoolCode.created_by: None}, synchronize_session=False
        )
        db.query(LeaderboardPeriod).filter(LeaderboardPeriod.user_id == user.id).delete(synchronize_session=False)
        db.query(UserQuestionSeen).filter(UserQuestionSeen.user_id == user.id).delete(synchronize_session=False)
        db.query(TopicProgress).filter(TopicProgress.user_id == user.id).delete(synchronize_session=False)
        db.query(SubjectProgress).filter(SubjectProgress.user_id == user.id).delete(synchronize_session=False)
        db.query(QuizSession).filter(QuizSession.user_id == user.id).delete(synchronize_session=False)

        # Delete the user
        db.delete(user)
        db.commit()
    except Exception:
        db.rollback()
        logger.exception("Account deletion failed for user_id=%s", user.id)
        raise HTTPException(
            status_code=status.HTTP_500_INTERNAL_SERVER_ERROR,
            detail="Failed to delete account",
        )
    return None
