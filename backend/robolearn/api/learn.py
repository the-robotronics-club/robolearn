"""What learners use: the tutorials, and a record of the ones they have finished."""

from __future__ import annotations

from fastapi import APIRouter
from sqlalchemy import delete, select
from sqlalchemy.exc import IntegrityError

from .. import catalog
from ..config import settings
from ..deps import DB, CurrentUser
from ..models import Completion
from ..schemas import ProgressIn

router = APIRouter(tags=["learn"])


@router.get("/library")
def library():
    """Every path with its tutorials. Small enough to send whole, so searching happens in the browser."""
    paths, saved = catalog.paths(), catalog.playlists()
    listed = {catalog.playlist_id(url) for p in paths for url in catalog.urls(p)}
    return {
        "site_name": settings.site_name, "paths": paths,
        "playlists": {key: videos for key, videos in saved.items() if key in listed},
    }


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
