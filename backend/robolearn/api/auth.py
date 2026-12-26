from __future__ import annotations

from datetime import timedelta
from typing import Annotated

from fastapi import APIRouter, Cookie, HTTPException, Request, Response
from sqlalchemy import delete, select
from sqlalchemy.exc import IntegrityError

from ..config import settings
from ..db import utcnow
from ..deps import COOKIE, DB, CurrentUser, MaybeUser
from ..limits import GUESSES, GUESSES_IN_ALL, SIGN_UPS
from ..models import AuthSession, PasswordReset, User
from ..schemas import LoginIn, PasswordIn, RegisterIn, ResetIn
from ..security import DUMMY_HASH, hash_password, hash_token, new_token, verify_password

router = APIRouter(prefix="/auth", tags=["auth"])


def user_view(user: User) -> dict:
    return {
        "username": user.username, "display_name": user.display_name, "role": user.role,
        "google": user.google_id is not None, "password": bool(user.password_hash),
    }


def is_https(request: Request) -> bool:
    return settings.cookie_secure or request.url.scheme == "https"


def start_session(db: DB, request: Request, response: Response, user: User) -> dict:
    token, life = new_token(), timedelta(days=settings.session_days)
    db.execute(delete(AuthSession).where(AuthSession.expires_at < utcnow()))
    db.add(AuthSession(token_hash=hash_token(token), user_id=user.id, expires_at=utcnow() + life))
    db.commit()
    response.set_cookie(
        COOKIE, token, max_age=int(life.total_seconds()), httponly=True, samesite="lax",
        secure=is_https(request), path="/",
    )
    return user_view(user)


@router.post("/register", status_code=201)
def register(body: RegisterIn, db: DB, request: Request, response: Response):
    SIGN_UPS.use(request.client.host)
    user = User(
        username=body.username, username_key=body.username.lower(),
        display_name=body.display_name or body.username, password_hash=hash_password(body.password),
    )
    db.add(user)
    try:
        db.flush()
    except IntegrityError:
        raise HTTPException(409, "Somebody got to that username first. Try another one.") from None
    return start_session(db, request, response, user)


@router.post("/login")
def login(body: LoginIn, db: DB, request: Request, response: Response):
    name, address = body.username.strip().lower(), request.client.host
    GUESSES.use((address, name))
    GUESSES_IN_ALL.use(address)
    user = db.scalar(select(User).where(User.username_key == name))
    has_one = user is not None and user.password_hash != ""
    valid = verify_password(body.password, user.password_hash if has_one else DUMMY_HASH)
    if not has_one or not valid or not user.is_active:
        raise HTTPException(401, "Wrong username or password. We can't say which, so check them both.")
    GUESSES.give_back((address, name))
    GUESSES_IN_ALL.give_back(address)
    return start_session(db, request, response, user)


@router.post("/logout", status_code=204)
def logout(db: DB, response: Response, session: Annotated[str | None, Cookie()] = None):
    if session:
        db.execute(delete(AuthSession).where(AuthSession.token_hash == hash_token(session)))
        db.commit()
    response.delete_cookie(COOKIE, path="/")


@router.post("/password", status_code=204)
def change_password(body: PasswordIn, db: DB, user: CurrentUser, request: Request, session: Annotated[str, Cookie()]):
    """Signs out every other device, in case somebody else knew the old password."""
    guess = (request.client.host, user.username_key)
    GUESSES.use(guess)
    if user.password_hash and not verify_password(body.current, user.password_hash):
        raise HTTPException(422, "The current password is not right")
    GUESSES.give_back(guess)
    user.password_hash = hash_password(body.password)
    db.execute(delete(AuthSession).where(AuthSession.user_id == user.id, AuthSession.token_hash != hash_token(session)))
    db.execute(delete(PasswordReset).where(PasswordReset.user_id == user.id))
    db.commit()


@router.post("/reset")
def reset_password(body: ResetIn, db: DB, request: Request, response: Response):
    """Sets a new password with a link from an admin, and signs the person in. The link works once."""
    address = request.client.host
    GUESSES_IN_ALL.use(address)
    reset = db.get(PasswordReset, hash_token(body.token))
    if reset is None or reset.expires_at < utcnow() or not reset.user.is_active:
        raise HTTPException(410, "This link has been used or is too old. Ask an admin of the club for a new one.")
    GUESSES_IN_ALL.give_back(address)
    user = reset.user
    user.password_hash = hash_password(body.password)
    db.execute(delete(PasswordReset).where(PasswordReset.user_id == user.id))
    db.execute(delete(AuthSession).where(AuthSession.user_id == user.id))
    return start_session(db, request, response, user)


@router.get("/me")
def me(user: MaybeUser):
    return user_view(user) if user else None
