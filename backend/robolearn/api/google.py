"""Signing in with Google. The first time, people choose a name, or connect the account that they already have here."""

from __future__ import annotations

import hmac
import logging
import re
import secrets
import unicodedata
from typing import Annotated

from fastapi import APIRouter, Cookie, HTTPException, Request, Response
from fastapi.responses import RedirectResponse
from sqlalchemy import select
from sqlalchemy.exc import IntegrityError

from .. import google
from ..config import settings
from ..deps import DB, CurrentUser, MaybeUser
from ..limits import GUESSES_IN_ALL, SIGN_UPS
from ..models import User
from ..schemas import NameIn
from ..security import hash_token, new_token, seal, unseal
from .auth import is_https, start_session, user_view

router = APIRouter(prefix="/auth/google", tags=["auth"])
log = logging.getLogger("uvicorn.error")

# Both cookies live for a few minutes, and only go to the addresses in this file.
ASKED, NEWCOMER, HERE, MINUTES = "google_asked", "google_new", "/api/auth/google", 15
Newcomer = Annotated[str | None, Cookie(alias=NEWCOMER)]


def _back(request: Request) -> str:
    """The address that has to be registered at Google, for the name that the visitor used for this site."""
    return f"{'https' if is_https(request) else 'http'}://{request.url.netloc}{HERE}/callback"


def _keep(request: Request, response: Response, name: str, value: str) -> None:
    response.set_cookie(name, value, max_age=MINUTES * 60, httponly=True, samesite="lax", secure=is_https(request), path=HERE)


def _nonce(asked: str) -> str:
    return hash_token(f"nonce {asked}")


@router.post("")
def ask(request: Request, response: Response):
    """The address at Google to go to. The cookie proves later that it was this browser that asked."""
    if not settings.google:
        raise HTTPException(404, "Signing in with Google is not switched on here")
    asked = new_token()
    _keep(request, response, ASKED, asked)
    return {"url": google.sign_in_address(_back(request), hash_token(asked), _nonce(asked))}


@router.get("/callback", include_in_schema=False)
def callback(
    db: DB, user: MaybeUser, request: Request, code: str = "", state: str = "", error: str = "",
    asked: Annotated[str | None, Cookie(alias=ASKED)] = None,
):
    """Where Google sends people back to."""
    def go(where: str) -> RedirectResponse:
        response = RedirectResponse(where, status_code=303, headers={"Cache-Control": "no-store"})
        response.delete_cookie(ASKED, path=HERE)
        return response

    failed = "/account?google=" if user else "/login?google="
    if not settings.google or not asked or not hmac.compare_digest(state.encode(), hash_token(asked).encode()):
        return go(failed + "late")
    if error or not code:
        return go(failed + ("cancelled" if error == "access_denied" else "failed"))
    address = request.client.host
    GUESSES_IN_ALL.use(address)
    try:
        number, name = google.who(code, _back(request), _nonce(asked))
    except google.GoogleError as exc:
        log.warning("Sign-in with Google: %s", exc)
        return go(failed + "failed")
    GUESSES_IN_ALL.give_back(address)

    owner = db.scalar(select(User).where(User.google_id == number))
    if user:
        if owner is None and user.google_id is None:
            return go("/account?google=" + ("connected" if _connect(db, user, number) else "taken"))
        return go("/account?google=" + ("connected" if owner and owner.id == user.id else "taken"))
    if owner is None:
        response = go("/welcome")
        _keep(request, response, NEWCOMER, seal({"number": number, "name": name}, settings.google_client_secret, MINUTES))
        return response
    if not owner.is_active:
        return go("/login?google=suspended")
    response = go("/welcome")
    start_session(db, request, response, owner)
    return response


def _connect(db: DB, user: User, number: str) -> bool:
    user.google_id = number
    try:
        db.commit()
    except IntegrityError:  # another tab was faster
        db.rollback()
        return False
    return True


def _newcomer(sealed: str | None) -> dict:
    found = unseal(sealed, settings.google_client_secret) if sealed and settings.google else None
    if found is None:
        raise HTTPException(410, "That took a little too long, so Google has to vouch for you again. Go back to “Sign in” and press the button once more.")
    return found


@router.get("/new")
def newcomer(new: Newcomer = None):
    """The name of somebody whom Google knows, and we do not yet."""
    return {"name": _newcomer(new)["name"]}


def _username(name: str) -> str:
    """Nobody has to type it, but it has to be there: a name for the lists of the instructors, such as ada-lovelace-4821."""
    plain = unicodedata.normalize("NFKD", name).encode("ascii", "ignore").decode().lower()
    return f"{re.sub(r'[^a-z0-9]+', '-', plain).strip('-')[:18].strip('-') or 'member'}-{secrets.randbelow(9000) + 1000}"


@router.post("/new", status_code=201)
def register(body: NameIn, db: DB, request: Request, response: Response, new: Newcomer = None):
    number = _newcomer(new)["number"]
    SIGN_UPS.use(request.client.host)
    for _ in range(5):  # the username may be taken
        user = db.scalar(select(User).where(User.google_id == number))
        if user is None:
            username = _username(body.display_name)
            user = User(username=username, username_key=username, display_name=body.display_name, password_hash="", google_id=number)
            db.add(user)
            try:
                db.flush()
            except IntegrityError:
                db.rollback()
                continue
        if not user.is_active:
            raise HTTPException(403, "This account is suspended. Ask an admin of the club.")
        response.delete_cookie(NEWCOMER, path=HERE)
        return start_session(db, request, response, user)
    raise HTTPException(503, "We couldn’t find a free username. Try again.")


@router.post("/connect")
def connect(db: DB, user: CurrentUser, response: Response, new: Newcomer = None):
    """For somebody who came from Google, and then signed in to the account that they already had."""
    number = _newcomer(new)["number"]
    if user.google_id != number and (user.google_id or not _connect(db, user, number)):
        raise HTTPException(409, "This account or that Google account is already connected to another one")
    response.delete_cookie(NEWCOMER, path=HERE)
    return user_view(user)


@router.delete("")
def disconnect(db: DB, user: CurrentUser):
    if not user.password_hash:
        raise HTTPException(422, "Set a password first, or you’d lock yourself out")
    user.google_id = None
    db.commit()
    return user_view(user)
