"""Visitors suggest tutorials and report problems. Instructors decide what happens with them."""

from __future__ import annotations

from fastapi import APIRouter, HTTPException, Request
from sqlalchemy import delete, func, select

from .. import catalog, links
from ..deps import DB, MaybeUser, Staff
from ..limits import SUGGESTIONS
from ..models import Suggestion
from ..schemas import DismissIn, SuggestionIn

router = APIRouter(tags=["suggestions"])

MOST = 1000  # waiting at the same time, so nobody can fill the disk
MOST_ALIKE = 20  # about the same link


@router.post("/suggestions", status_code=201)
def suggest(body: SuggestionIn, db: DB, user: MaybeUser, request: Request):
    """Open to everyone, with or without an account."""
    SUGGESTIONS.use(request.client.host)
    # The same video can have many addresses. The library uses one of them.
    url = found["url"] if (found := links.youtube(body.url)) else body.url
    if body.kind == "tutorial" and url.startswith("/"):
        raise HTTPException(422, "Paste a full link, starting with https://")
    listed = [p.title for p in catalog.paths() if url in catalog.urls(p)]
    if body.kind == "tutorial" and listed:
        raise HTTPException(409, f"That one is already here, in {' and '.join(listed)}. You have good taste.")
    if body.kind == "problem" and not listed:
        raise HTTPException(404, "That tutorial is not on the site any more")
    alike = db.scalar(select(func.count()).where(Suggestion.kind == body.kind, Suggestion.url == url))
    if alike < MOST_ALIKE:
        if db.scalar(select(func.count(Suggestion.id))) >= MOST:
            raise HTTPException(503, "Too many suggestions are waiting to be read. Please try again another day.")
        path = body.path if catalog.get(body.path) else ""
        db.add(Suggestion(kind=body.kind, url=url, note=body.note, path=path, user_id=user.id if user else None))
        db.commit()
    return {"url": url}


@router.get("/manage/suggestions")
def waiting(db: DB, user: Staff):
    """One entry for each link, newest first, with everything that people said about it."""
    known = set().union(*map(catalog.urls, catalog.paths()))
    entries: dict[tuple[str, str], dict] = {}
    for s in db.scalars(select(Suggestion).order_by(Suggestion.id.desc())):
        # Nothing left to do: the tutorial has been added, or the one with the problem has been removed.
        if (s.url in known) == (s.kind == "tutorial"):
            db.delete(s)
            continue
        entry = entries.setdefault((s.kind, s.url), {"kind": s.kind, "url": s.url, "path": "", "messages": []})
        entry["path"] = entry["path"] or s.path
        by = "Weekly link check" if s.automatic else s.user.display_name if s.user else None
        entry["messages"].append({"note": s.note, "by": by, "at": s.created_at})
    db.commit()
    return list(entries.values())


@router.post("/manage/suggestions/dismiss", status_code=204)
def dismiss(body: DismissIn, db: DB, user: Staff):
    db.execute(delete(Suggestion).where(Suggestion.kind == body.kind, Suggestion.url == body.url))
    db.commit()
