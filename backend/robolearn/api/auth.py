from __future__ import annotations

from datetime import timedelta
from typing import Annotated

from fastapi import APIRouter, Cookie, HTTPException, Request, Response
from sqlalchemy import delete, select
from sqlalchemy.exc import IntegrityError

from ..config import settings
from ..db import utcnow
from ..deps import COOKIE, DB, MaybeUser
from ..limits import GUESSES, GUESSES_IN_ALL, SIGN_UPS
from ..models import AuthSession, User
from ..schemas import LoginIn, RegisterIn
from ..security import DUMMY_HASH, hash_password, hash_token, new_token, verify_password

router = APIRouter(prefix="/auth", tags=["auth"])


def user_view(user: User) -> dict:
    return {"username": user.username, "display_name": user.display_name, "role": user.role}


def _start_session(db: DB, request: Request, response: Response, user: User) -> dict:
    token, life = new_token(), timedelta(days=settings.session_days)
    db.execute(delete(AuthSession).where(AuthSession.expires_at < utcnow()))
    db.add(AuthSession(token_hash=hash_token(token), user_id=user.id, expires_at=utcnow() + life))
    db.commit()
    response.set_cookie(
        COOKIE, token, max_age=int(life.total_seconds()), httponly=True, samesite="lax",
        secure=settings.cookie_secure or request.url.scheme == "https", path="/",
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
        raise HTTPException(409, "That username is taken") from None
    return _start_session(db, request, response, user)


@router.post("/login")
def login(body: LoginIn, db: DB, request: Request, response: Response):
    name, address = body.username.strip().lower(), request.client.host
    GUESSES.use((address, name))
    GUESSES_IN_ALL.use(address)
    user = db.scalar(select(User).where(User.username_key == name))
    valid = verify_password(body.password, user.password_hash if user else DUMMY_HASH)
    if not user or not valid or not user.is_active:
        raise HTTPException(401, "Wrong username or password")
    GUESSES.give_back((address, name))
    GUESSES_IN_ALL.give_back(address)
    return _start_session(db, request, response, user)


@router.post("/logout", status_code=204)
def logout(db: DB, response: Response, session: Annotated[str | None, Cookie()] = None):
    if session:
        db.execute(delete(AuthSession).where(AuthSession.token_hash == hash_token(session)))
        db.commit()
    response.delete_cookie(COOKIE, path="/")


@router.get("/me")
def me(user: MaybeUser):
    return user_view(user) if user else None
