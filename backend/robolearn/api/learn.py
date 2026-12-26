"""What learners use: the tutorials, a record of the ones they have finished, and which ones helped people."""

from __future__ import annotations

from fastapi import APIRouter, HTTPException
from sqlalchemy import delete, func, select
from sqlalchemy.exc import IntegrityError

from .. import catalog
from ..config import settings
from ..deps import DB, CurrentUser, MaybeUser
from ..models import Completion, Helped, Lesson, User
from ..schemas import HelpedIn, LearningPath, ProgressIn

router = APIRouter(tags=["learn"])


def _shown(db: DB) -> list[LearningPath]:
    """The paths, without members' tutorials that this database does not have. Their text is not in content/."""
    paths = catalog.paths()
    if not any(map(catalog.written, paths)):
        return paths
    there = {f"/tutorials/{code}" for code in db.scalars(select(Lesson.code).where(Lesson.live.is_not(None)))}
    return [
        p.model_copy(update={"stages": [
            s.model_copy(update={"tutorials": [t for t in s.tutorials if not t.url.startswith("/") or t.url in there]}) for s in p.stages
        ]}) for p in paths
    ]


@router.get("/library")
def library(db: DB):
    """Every path with its tutorials, and the challenges. Small enough to send whole, so searching happens in the browser."""
    paths, saved = _shown(db), catalog.playlists()
    listed = {catalog.playlist_id(url) for p in paths for url in catalog.urls(p)}
    return {
        "site_name": settings.site_name, "google": settings.google, "paths": paths,
        "playlists": {key: videos for key, videos in saved.items() if key in listed},
        "challenges": [found.model_dump(exclude={"starter"}) for found, _ in catalog.challenges().values()],
    }


@router.get("/challenges/{slug}")
def challenge(slug: str):
    """The code to start from and the check. Both run in the learner's browser, never here."""
    if slug not in catalog.challenges():
        raise HTTPException(404, "There is no such challenge")
    found, check = catalog.challenges()[slug]
    return {"starter": found.starter, "check": check}


def _done(db: DB, user_id: int) -> list[str]:
    return list(db.scalars(
        select(Completion.url).where(Completion.user_id == user_id).order_by(Completion.done_at, Completion.url)
    ))


@router.get("/progress")
def progress(db: DB, user: CurrentUser):
    return _done(db, user.id)


@router.put("/progress")
def update_progress(body: ProgressIn, db: DB, user: CurrentUser):
    """Removes ticks, then adds some. Anything that is not in the library is ignored."""
    if body.undone:
        db.execute(delete(Completion).where(Completion.user_id == user.id, Completion.url.in_(body.undone)))
        db.commit()
    wanted = set(body.done) & catalog.tickable()
    for _ in range(3):  # another tab may be adding the same ticks at this moment
        try:
            db.add_all(Completion(user_id=user.id, url=url) for url in wanted - set(_done(db, user.id)))
            db.commit()
            break
        except IntegrityError:
            db.rollback()
    return _done(db, user.id)


def _listed() -> set[str]:
    return set().union(*map(catalog.urls, catalog.paths()))


@router.get("/helped")
def helped(db: DB, user: MaybeUser):
    """How many people each tutorial helped, and which ones helped you. Accounts that were turned off do not count."""
    listed = _listed()
    counts = db.execute(select(Helped.url, func.count()).join(User).where(User.is_active).group_by(Helped.url))
    mine = db.scalars(select(Helped.url).where(Helped.user_id == user.id)) if user else ()
    return {"counts": {url: n for url, n in counts if url in listed}, "mine": [url for url in mine if url in listed]}


@router.put("/helped")
def update_helped(body: HelpedIn, db: DB, user: CurrentUser):
    """Needs an account, so that everyone counts once."""
    if body.url not in _listed():
        raise HTTPException(404, "That tutorial is not on the site any more")
    db.execute(delete(Helped).where(Helped.user_id == user.id, Helped.url == body.url))
    if body.on:
        db.add(Helped(user_id=user.id, url=body.url))
    try:
        db.commit()
    except IntegrityError:  # a double click: the other one has just saved it
        db.rollback()
    return helped(db, user)
