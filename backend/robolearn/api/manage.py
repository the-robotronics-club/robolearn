"""For instructors: edit the paths and see how learners are doing. Admins can also change roles."""

from __future__ import annotations

import urllib.error
from datetime import timedelta

from fastapi import APIRouter, HTTPException
from sqlalchemy import delete, select

from .. import catalog, chores, links
from ..db import utcnow
from ..deps import DB, Admin, Staff
from ..models import AuthSession, Completion, PasswordReset, User
from ..schemas import LearningPath, PersonIn
from ..security import hash_token, new_token

router = APIRouter(prefix="/manage", tags=["manage"])


def _write(doc: LearningPath) -> LearningPath:
    try:
        catalog.save(links.add_playlists(doc))
    except OSError as exc:
        raise HTTPException(500, f"Could not write to the content folder: {exc.strerror}") from exc
    return doc


@router.post("/paths", status_code=201)
def create_path(doc: LearningPath, user: Staff):
    if catalog.get(doc.slug):
        raise HTTPException(409, "There is already a path with that short name")
    return _write(doc)


@router.put("/paths/{slug}")
def update_path(slug: str, doc: LearningPath, user: Staff):
    if catalog.get(slug) is None:
        raise HTTPException(404, "No such path")
    if doc.slug != slug:
        raise HTTPException(422, "The short name of a path cannot be changed")
    return _write(doc)


@router.delete("/paths/{slug}", status_code=204)
def delete_path(slug: str, user: Staff):
    if catalog.get(slug) is None:
        raise HTTPException(404, "No such path")
    catalog.delete(slug)


@router.get("/lookup")
def lookup(url: str, user: Staff):
    """Fills in the details of a YouTube link. Only ever contacts YouTube."""
    try:
        found = links.describe(url)
        if found and found["kind"] == "playlist":
            videos = links.playlist(catalog.playlist_id(found["url"]), check=False)
            found["length"] = links.length(videos) if videos else ""
    except urllib.error.HTTPError as exc:
        raise HTTPException(404, "YouTube has no such video, or it cannot be played on other sites") from exc
    except (OSError, ValueError, KeyError) as exc:
        raise HTTPException(502, "YouTube did not answer. Fill in the details by hand.") from exc
    if found is None:
        raise HTTPException(422, "That is not a link to a YouTube video or playlist")
    return found


@router.get("/people")
def people(db: DB, user: Staff):
    done: dict[int, dict] = {}
    for user_id, url, at in db.execute(select(Completion.user_id, Completion.url, Completion.done_at)):
        done.setdefault(user_id, {})[url] = at
    paths = [(p.slug, catalog.urls(p), catalog.project_keys(p)) for p in catalog.paths()]
    challenges = catalog.challenge_keys()

    def finished(ticks: set[str]) -> dict:
        counts = {slug: {"tutorials": len(urls & ticks), "projects": len(keys & ticks)} for slug, urls, keys in paths}
        return {slug: n for slug, n in counts.items() if any(n.values())}

    return [
        {
            "username": u.username, "display_name": u.display_name, "role": u.role, "is_active": u.is_active,
            "last_active": max(done[u.id].values()) if u.id in done else None,
            "finished": finished(set(done.get(u.id, {}))), "solved": len(challenges & set(done.get(u.id, {}))),
        }
        for u in db.scalars(select(User).order_by(User.username_key))
    ]


@router.patch("/people/{username}", status_code=204)
def update_person(username: str, body: PersonIn, db: DB, user: Admin):
    person = db.scalar(select(User).where(User.username_key == username.lower()))
    if person is None:
        raise HTTPException(404, "No such person")
    if person.id == user.id:
        raise HTTPException(422, "You cannot change your own role or access")
    if body.role is not None:
        person.role = body.role
    if body.is_active is not None:
        person.is_active = body.is_active
        if not body.is_active:
            db.execute(delete(AuthSession).where(AuthSession.user_id == person.id))
            db.execute(delete(PasswordReset).where(PasswordReset.user_id == person.id))
    db.commit()


@router.post("/people/{username}/reset", status_code=201)
def offer_reset(username: str, db: DB, user: Admin):
    """A code for a link with which this person can set a new password. An earlier link stops working."""
    person = db.scalar(select(User).where(User.username_key == username.lower()))
    if person is None:
        raise HTTPException(404, "No such person")
    if person.id == user.id:
        raise HTTPException(422, "Change your own password on your account page")
    if not person.is_active:
        raise HTTPException(422, "This account is suspended. Restore it first.")
    token, expires = new_token(), utcnow() + timedelta(hours=24)
    db.execute(delete(PasswordReset).where(PasswordReset.user_id == person.id))
    db.add(PasswordReset(token_hash=hash_token(token), user_id=person.id, expires_at=expires))
    db.commit()
    return {"token": token, "expires_at": expires}


@router.get("/upkeep")
def upkeep(user: Staff):
    """When the site last made a backup and last checked the links, and what it could not open."""
    return {"backup": chores.last_backup(), "links": chores.last_check()}
