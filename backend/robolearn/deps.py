from __future__ import annotations

from typing import Annotated

from fastapi import Cookie, Depends, HTTPException
from sqlalchemy.orm import Session

from .db import get_db, utcnow
from .models import AuthSession, User
from .security import hash_token

COOKIE = "session"
DB = Annotated[Session, Depends(get_db)]


def optional_user(db: DB, session: Annotated[str | None, Cookie()] = None) -> User | None:
    if not session:
        return None
    row = db.get(AuthSession, hash_token(session))
    if row is None or row.expires_at < utcnow() or not row.user.is_active:
        return None
    return row.user


MaybeUser = Annotated[User | None, Depends(optional_user)]


def signed_in(user: MaybeUser) -> User:
    if user is None:
        raise HTTPException(401, "Sign in to continue")
    return user


CurrentUser = Annotated[User, Depends(signed_in)]


def staff_only(user: CurrentUser) -> User:
    if not user.is_staff:
        raise HTTPException(403, "Instructors only")
    return user


Staff = Annotated[User, Depends(staff_only)]


def admin_only(user: CurrentUser) -> User:
    if user.role != "admin":
        raise HTTPException(403, "Administrators only")
    return user


Admin = Annotated[User, Depends(admin_only)]
