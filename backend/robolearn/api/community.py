"""What members share: the project gallery, and questions and answers about projects and members' tutorials."""

from __future__ import annotations

import urllib.error

from fastapi import APIRouter, HTTPException
from sqlalchemy import func, select
from sqlalchemy.exc import IntegrityError
from sqlalchemy.orm import contains_eager

from .. import catalog, showcase
from ..deps import DB, CurrentUser, MaybeUser, Staff
from ..limits import POSTS
from ..models import Build, Post, User
from ..schemas import AnswerIn, BuildIn, QuestionIn

router = APIRouter(tags=["community"])

MOST_BUILDS = 50  # by one person


def _projects() -> set[str]:
    return set().union(*map(catalog.project_keys, catalog.paths()))


def _askable() -> set[str]:
    """What questions can be about: projects, and the tutorials that members wrote."""
    return _projects().union(*map(catalog.written, catalog.paths()))


# ---------------------------------------------------------------- gallery


def _build(b: Build, user: User | None) -> dict:
    return {
        "id": b.id, "url": b.url, "site": b.site, "title": b.title, "author": b.author, "image": b.image,
        "project": b.project, "note": b.note, "by": b.user.display_name, "at": b.created_at,
        "mine": user is not None and b.user_id == user.id,
    }


@router.get("/builds")
def builds(db: DB, user: MaybeUser):
    """Newest first. Suspended people's entries are hidden."""
    rows = select(Build).join(Build.user).options(contains_eager(Build.user)).where(User.is_active)
    return {"sites": showcase.NAMES, "builds": [_build(b, user) for b in db.scalars(rows.order_by(Build.id.desc()))]}


@router.post("/builds", status_code=201)
def add_build(body: BuildIn, db: DB, user: CurrentUser):
    POSTS.use(user.id)
    if body.project and body.project not in _projects():
        raise HTTPException(404, "That project is not on the site any more")
    if db.scalar(select(func.count(Build.id)).where(Build.user_id == user.id)) >= MOST_BUILDS:
        raise HTTPException(409, f"You already have {MOST_BUILDS} projects here. Remove one first.")
    if showcase.place(body.url) is None:
        raise HTTPException(422, f"Paste the link of a project page on one of these sites: {', '.join(showcase.NAMES)}.")
    db.commit()  # lets go of the database while the other site answers
    try:
        page = showcase.look_up(body.url)
        if page is None:
            raise HTTPException(404, "There is no project on that page, or it is private")
    except urllib.error.HTTPError as exc:
        if exc.code in (400, 404, 410):
            raise HTTPException(404, "There is no such page, or it is private") from exc
        page = showcase.plain(body.url)
    except (OSError, ValueError, KeyError):
        page = showcase.plain(body.url)
    title = body.title or page["title"]
    if not title:
        raise HTTPException(422, f"{page['site']} won't tell us the title of that page. Type one and send it again.")
    build = Build(**page | {"title": title}, project=body.project, note=body.note, user=user)
    db.add(build)
    try:
        db.commit()
    except IntegrityError:
        db.rollback()
        raise HTTPException(409, "That one is already in the gallery. Great minds think alike.") from None
    return _build(build, user)


@router.delete("/builds/{ident}", status_code=204)
def remove_build(ident: int, db: DB, user: CurrentUser):
    build = db.get(Build, ident)
    if build is None or not (build.user_id == user.id or user.is_staff):
        raise HTTPException(404, "No such entry")
    db.delete(build)
    db.commit()


# ---------------------------------------------------------------- questions


def _post(p: Post, user: User | None) -> dict:
    gone = not p.body
    return {
        "id": p.id, "body": p.body, "by": None if gone else p.user.display_name, "at": p.created_at,
        "staff": not gone and p.user.is_staff, "mine": not gone and user is not None and p.user_id == user.id,
    }


def _shown():
    return select(Post).join(Post.user).options(contains_eager(Post.user)).where(User.is_active).order_by(Post.id)


def _threads(db: DB, where) -> list[tuple[Post, list[Post]]]:
    """Questions, newest first, each with its answers, oldest first."""
    questions = db.scalars(_shown().where(Post.parent_id.is_(None), where)).all()
    answers: dict[int, list[Post]] = {q.id: [] for q in questions}
    for a in db.scalars(_shown().where(Post.parent_id.in_(select(Post.id).where(Post.parent_id.is_(None), where)))):
        if a.parent_id in answers:
            answers[a.parent_id].append(a)
    return [(q, answers[q.id]) for q in reversed(questions) if q.body or answers[q.id]]


@router.get("/questions")
def questions(path: str, db: DB, user: MaybeUser):
    """Everything asked about the projects and the members' tutorials of one path, by project or tutorial."""
    found = catalog.get(path)
    if found is None:
        raise HTTPException(404, "No such path")
    shown: dict[str, list] = {}
    for q, answers in _threads(db, Post.project.in_(catalog.project_keys(found) | catalog.written(found))):
        shown.setdefault(q.project, []).append(_post(q, user) | {"answers": [_post(a, user) for a in answers]})
    return shown


@router.get("/questions/mine")
def my_questions(db: DB, user: CurrentUser):
    return [
        {"id": q.id, "project": q.project, "body": q.body, "at": q.created_at, "answers": sum(a.user_id != user.id for a in answers)}
        for q, answers in _threads(db, Post.user_id == user.id) if q.body and q.project in _askable()
    ]


@router.get("/manage/questions")
def unanswered(db: DB, user: Staff):
    """Questions that nobody else has answered yet, newest first."""
    return [
        {"id": q.id, "project": q.project, "body": q.body, "at": q.created_at, "by": q.user.display_name}
        for q, answers in _threads(db, Post.project.in_(_askable())) if q.body and all(a.user_id == q.user_id for a in answers)
    ]


def _add(post: Post, db: DB, user: User) -> dict:
    db.add(post)
    db.commit()
    return _post(post, user)


@router.post("/questions", status_code=201)
def ask(body: QuestionIn, db: DB, user: CurrentUser):
    POSTS.use(user.id)
    if body.project not in _askable():
        raise HTTPException(404, "That is not on the site any more")
    return _add(Post(project=body.project, body=body.body, user=user), db, user)


@router.post("/questions/{ident}/answers", status_code=201)
def answer(ident: int, body: AnswerIn, db: DB, user: CurrentUser):
    POSTS.use(user.id)
    question = db.get(Post, ident)
    if question is None or question.parent_id is not None:
        raise HTTPException(404, "That question has been removed")
    return _add(Post(project=question.project, parent_id=question.id, body=body.body, user=user), db, user)


@router.delete("/questions/{ident}", status_code=204)
def remove_post(ident: int, db: DB, user: CurrentUser):
    """Instructors remove a question with its answers. When its author does, other people's answers stay."""
    post = db.get(Post, ident)
    if post is None or not (post.user_id == user.id or user.is_staff):
        raise HTTPException(404, "No such question or answer")
    if not user.is_staff and db.scalar(select(func.count(Post.id)).where(Post.parent_id == post.id, Post.user_id != user.id)):
        post.body = ""
    else:
        db.delete(post)
    db.commit()
