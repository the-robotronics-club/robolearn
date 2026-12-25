"""Tutorials that members write on the site. An instructor reads each one before it appears, and every change to it too.

The text is in the database. When it is published, the file of its path gets an entry for it like any other tutorial, so
instructors can move or remove it under Manage, and ticks, votes, search and groups need to know nothing about it.
"""

from __future__ import annotations

from typing import Annotated

from fastapi import APIRouter, Body, HTTPException
from fastapi.responses import FileResponse
from sqlalchemy import delete, func, select, update

from .. import catalog, pictures
from ..db import utcnow
from ..deps import DB, CurrentUser, MaybeUser, Staff
from ..limits import PICTURES, POSTS
from ..models import Lesson, Picture, Post, User
from ..schemas import LessonIn, LessonStart, LessonText, PublishIn, ReturnIn, Step, Tutorial, VersionIn
from ..security import new_code

router = APIRouter(tags=["lessons"])

MOST = 30  # by one person
MOST_PICTURES = 300  # by one person
ALL_PICTURES = 1_000_000_000  # bytes, so that nobody can fill the disk


def _url(lesson: Lesson) -> str:
    return f"/tutorials/{lesson.code}"


def _get(db: DB, code: str) -> Lesson:
    lesson = db.scalar(select(Lesson).where(Lesson.code == code))
    if lesson is None:
        raise HTTPException(404, "There is no such tutorial")
    return lesson


def _own(db: DB, code: str, user: User) -> Lesson:
    lesson = _get(db, code)
    if lesson.user_id != user.id:
        raise HTTPException(404, "There is no such tutorial")
    return lesson


def _change(db: DB, lesson: Lesson, version: int, **values) -> None:
    """Changes the version that somebody was looking at, or refuses if there is a newer one."""
    row = update(Lesson).where(Lesson.id == lesson.id, Lesson.version == version)
    if not db.execute(row.values(version=version + 1, **values)).rowcount:
        db.rollback()
        raise HTTPException(409, "This tutorial was changed somewhere else in the meantime. Reload the page to see the latest version.")


# ---------------------------------------------------------------- its place in a path


def _entry(lesson: Lesson, text: LessonText) -> Tutorial:
    parts = [p for s in text.steps for p in s.parts]
    cover = next((f"picture:{p.file}" for p in parts if p.type == "picture"), "") or next((p.id for p in parts if p.type == "video"), "")
    return Tutorial(
        title=text.title, url=_url(lesson), source=lesson.user.display_name[:60], kind="guide", level=text.level,
        length=text.length, tools=text.tools, cover=cover, note=text.note,
    )


def _relist(url: str, entry: Tutorial | None) -> int:
    """Replaces the tutorial in every path that lists it, or removes it. Returns in how many it was."""
    found = [p for p in catalog.paths() if url in catalog.urls(p)]
    for path in found:
        path = path.model_copy(deep=True)
        for stage in path.stages:
            stage.tutorials = [entry if t.url == url else t for t in stage.tutorials if entry or t.url != url]
        catalog.save(path)
    return len(found)


def _publish(db: DB, lesson: Lesson, version: int, slug: str, stage: int) -> None:
    text = LessonText.model_validate(lesson.draft)
    entry = _entry(lesson, text)
    path = catalog.get(slug)
    listed = any(entry.url in catalog.urls(p) for p in catalog.paths())
    if not listed and (path is None or stage >= len(path.stages)):
        raise HTTPException(422, "Choose the path and the stage where it belongs.")
    _change(db, lesson, version, state="live", live=lesson.draft, remark="", published_at=lesson.published_at or utcnow())
    try:
        if listed:
            _relist(entry.url, entry)
        else:
            path = path.model_copy(deep=True)
            path.stages[stage].tutorials.append(entry)
            catalog.save(path)
    except OSError as exc:
        db.rollback()
        raise HTTPException(500, f"Could not write to the content folder: {exc.strerror}") from exc
    db.commit()


# ---------------------------------------------------------------- reading


@router.get("/lessons/{code}")
def read(code: str, db: DB, user: MaybeUser):
    lesson = _get(db, code)
    if lesson.live is None:
        raise HTTPException(404, "There is no such tutorial")
    return {
        "code": lesson.code, "text": lesson.live, "by": lesson.user.display_name, "at": lesson.published_at,
        "mine": user is not None and user.id == lesson.user_id, "version": lesson.version,
    }


# ---------------------------------------------------------------- writing


@router.get("/lessons")
def mine(db: DB, user: CurrentUser):
    """Everything that you are writing or have written, the latest first."""
    asked = dict(db.execute(
        select(Post.project, func.count()).where(Post.parent_id.is_(None), Post.body != "", Post.user_id != user.id).group_by(Post.project)
    ).tuples().all())
    return [
        {
            "code": x.code, "title": x.draft["title"], "state": x.state, "live": x.live is not None, "remark": x.remark,
            "changed_at": x.changed_at, "questions": asked.get(_url(x), 0),
        }
        for x in db.scalars(select(Lesson).where(Lesson.user_id == user.id).order_by(Lesson.changed_at.desc(), Lesson.id.desc()))
    ]


@router.post("/lessons", status_code=201)
def begin(body: LessonStart, db: DB, user: CurrentUser):
    POSTS.use(user.id)
    if db.scalar(select(func.count(Lesson.id)).where(Lesson.user_id == user.id)) >= MOST:
        raise HTTPException(409, f"You already have {MOST} tutorials here. Finish or delete one first.")
    path = body.path if catalog.get(body.path) else ""
    first = Step(title="What you need", parts=[{"type": "text", "text": ""}])
    lesson = Lesson(code=new_code(10), user=user, draft=LessonText(path=path, steps=[first, Step(parts=[{"type": "text", "text": ""}])]).model_dump())
    db.add(lesson)
    db.commit()
    return {"code": lesson.code}


@router.get("/lessons/{code}/draft")
def draft(code: str, db: DB, user: CurrentUser):
    """For its author, and for instructors once it has been sent to them."""
    lesson = _get(db, code)
    if lesson.user_id != user.id and not (user.is_staff and lesson.state == "waiting"):
        raise HTTPException(404, "There is no such tutorial")
    return {
        "code": lesson.code, "version": lesson.version, "state": lesson.state, "remark": lesson.remark, "live": lesson.live is not None,
        "text": lesson.draft, "by": lesson.user.display_name, "mine": lesson.user_id == user.id,
    }


@router.put("/lessons/{code}")
def save(code: str, body: LessonIn, db: DB, user: CurrentUser):
    lesson = _own(db, code, user)
    if lesson.state == "waiting":
        raise HTTPException(409, "An instructor may be reading it right now. Take it back first, then change it.")
    names = {p.file for s in body.draft.steps for p in s.parts if p.type == "picture"}
    if names - set(db.scalars(select(Picture.name).where(Picture.user_id == user.id, Picture.name.in_(names)))):
        raise HTTPException(422, "One of the pictures is not here any more. Remove it and add it again.")
    _change(db, lesson, body.version, draft=body.draft.model_dump(), state="draft" if lesson.state == "live" else lesson.state, changed_at=utcnow())
    db.commit()
    return {"version": body.version + 1}


def _missing(text: LessonText) -> list[str]:
    needs = [what for what, there in (("a title", text.title), ("a sentence about what people will learn", text.note), ("at least one step", text.steps)) if not there]
    for i, step in enumerate(text.steps, 1):
        if not step.title:
            needs.append(f"a title for step {i}")
        if not step.parts:
            needs.append(f"something in step {i}")
    return needs


@router.post("/lessons/{code}/send")
def send(code: str, body: VersionIn, db: DB, user: CurrentUser):
    """To the instructors. What an instructor writes appears at once."""
    POSTS.use(user.id)
    lesson = _own(db, code, user)
    if lesson.state == "waiting":
        raise HTTPException(409, "It is with the instructors already.")
    text = LessonText.model_validate(lesson.draft)
    for step in text.steps:  # boxes that were left empty
        step.parts = [p for p in step.parts if (p.type == "picture" or (p.id if p.type == "video" else p.text.strip()))]
    text.steps = [s for s in text.steps if s.title and s.title != "What you need" or s.parts]
    needs = _missing(text)
    if user.is_staff and not text.path and not any(_url(lesson) in catalog.urls(p) for p in catalog.paths()):
        needs.append("a path to put it in")
    if needs:
        shown = needs[:5] + ["a few other things"] * (len(needs) > 5)
        raise HTTPException(422, f"Nearly there. It still needs {', '.join(shown[:-1])}{' and ' if shown[1:] else ''}{shown[-1]}.")
    lesson.draft = text.model_dump()
    if user.is_staff:
        _publish(db, lesson, body.version, text.path, text.stage)
        return {"state": "live"}
    _change(db, lesson, body.version, draft=lesson.draft, state="waiting", remark="", changed_at=utcnow())
    db.commit()
    return {"state": "waiting"}


@router.post("/lessons/{code}/recall")
def recall(code: str, body: VersionIn, db: DB, user: CurrentUser):
    """Its author takes it back from the instructors, to change something."""
    lesson = _own(db, code, user)
    if lesson.state != "waiting":
        raise HTTPException(409, "An instructor was faster. Reload the page to see what they said.")
    _change(db, lesson, body.version, state="draft")
    db.commit()
    return {"state": "draft"}


@router.delete("/lessons/{code}", status_code=204)
def remove(code: str, db: DB, user: CurrentUser):
    lesson = _own(db, code, user)
    url = _url(lesson)
    db.execute(delete(Post).where(Post.project == url))
    db.delete(lesson)
    db.commit()
    _relist(url, None)


# ---------------------------------------------------------------- instructors


@router.get("/manage/lessons")
def waiting(db: DB, user: Staff):
    """What members have sent, the one that has waited longest first."""
    rows = select(Lesson).join(Lesson.user).where(Lesson.state == "waiting", User.is_active).order_by(Lesson.changed_at)
    return [{"code": x.code, "title": x.draft["title"], "note": x.draft["note"], "by": x.user.display_name, "at": x.changed_at, "live": x.live is not None} for x in db.scalars(rows)]


@router.post("/manage/lessons/{code}/publish")
def publish(code: str, body: PublishIn, db: DB, user: Staff):
    lesson = _get(db, code)
    if lesson.state != "waiting":
        raise HTTPException(409, "It is not waiting any more. Somebody else may have dealt with it, or its author has taken it back.")
    _publish(db, lesson, body.version, body.path, body.stage)
    return {"state": "live"}


@router.post("/manage/lessons/{code}/return")
def send_back(code: str, body: ReturnIn, db: DB, user: Staff):
    """With a remark that says what to change. Of a published one, readers keep the version that was approved."""
    lesson = _get(db, code)
    if lesson.state != "waiting":
        raise HTTPException(409, "It is not waiting any more. Somebody else may have dealt with it, or its author has taken it back.")
    _change(db, lesson, body.version, state="back", remark=body.remark)
    db.commit()
    return {"state": "back"}


@router.post("/manage/lessons/{code}/take-down")
def take_down(code: str, body: ReturnIn, db: DB, user: Staff):
    """Off the site. Its author keeps the text, and can improve it and send it again."""
    lesson = _get(db, code)
    if lesson.live is None:
        raise HTTPException(409, "It is not on the site.")
    _change(db, lesson, body.version, state="back", live=None, remark=body.remark)
    db.commit()
    _relist(_url(lesson), None)
    return {"state": "back"}


# ---------------------------------------------------------------- pictures


@router.post("/pictures", status_code=201)
def add_picture(data: Annotated[bytes, Body(media_type="image/jpeg")], db: DB, user: CurrentUser):
    PICTURES.use(user.id)
    size = pictures.measure(data)
    if size is None or max(size) > pictures.LARGEST:
        raise HTTPException(422, "That is not a JPEG picture, or it is far too large")
    if db.scalar(select(func.count()).select_from(Picture).where(Picture.user_id == user.id)) >= MOST_PICTURES:
        raise HTTPException(409, f"You already have {MOST_PICTURES} pictures here. Ones that you remove from a tutorial stop counting after a day.")
    if (db.scalar(select(func.sum(Picture.size))) or 0) + len(data) > ALL_PICTURES:
        raise HTTPException(503, "There is no room for more pictures. Please tell an admin of the club.")
    name = pictures.save(data, *size)
    db.add(Picture(name=name, user_id=user.id, size=len(data)))
    db.commit()
    return {"name": name}


@router.get("/pictures/{name}")
def picture(name: str):
    file = pictures.find(name)
    if file is None:
        raise HTTPException(404, "There is no such picture")
    return FileResponse(file, media_type="image/jpeg", headers={"Cache-Control": "public, max-age=31536000, immutable"})
