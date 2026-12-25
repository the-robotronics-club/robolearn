"""A few people who take one path at the same time and see how the others are getting on. No rankings: members are in the order they joined."""

from __future__ import annotations

from datetime import date, timedelta

from fastapi import APIRouter, HTTPException
from sqlalchemy import func, select
from sqlalchemy.exc import IntegrityError
from sqlalchemy.orm import selectinload

from .. import catalog
from ..deps import DB, CurrentUser, MaybeUser, Staff
from ..limits import POSTS
from ..models import Completion, Group, Member, User
from ..schemas import GroupChange, GroupIn, LearningPath
from ..security import new_code

router = APIRouter(prefix="/groups", tags=["groups"])

MOST_MEMBERS = 8
MOST_GROUPS = 5  # for one person
RECENT = 8


def _path(slug: str) -> LearningPath | None:
    found = catalog.get(slug)
    return None if found is None or found.shelf else found


def _here(group: Group) -> list[Member]:
    """Everyone in it, the longest first. Suspended people are not shown."""
    return [m for m in group.members if not m.removed and m.user.is_active]


def _plan(group: Group, path: LearningPath | None) -> tuple[int, date | None]:
    """(the stage the group is at, counted from 0; the last day for it). No day when there is no plan, or when it has ended."""
    last = max(0, len(path.stages) - 1) if path else 0
    start = min(group.stage, last)
    if not group.pace:
        return start, None
    now = start + max(0, (date.today() - group.since).days) // group.pace
    return (now, group.since + timedelta(days=(now - start + 1) * group.pace - 1)) if now <= last else (last, None)


def _summary(group: Group, user: User | None) -> dict:
    here, (stage, until) = _here(group), _plan(group, _path(group.path))
    mine = next((m for m in group.members if user and m.user_id == user.id), None)
    return {
        "code": group.code, "name": group.name, "path": group.path, "open": group.open, "pace": group.pace, "stage": stage, "until": until,
        "count": len(here), "full": len(here) >= MOST_MEMBERS,
        "member": mine is not None and not mine.removed, "removed": mine is not None and mine.removed,
    }


def _keys(path: LearningPath) -> set[str]:
    return catalog.urls(path) | catalog.project_keys(path)


def _whole(group: Group, db: DB, user: User) -> dict:
    """What members see: also who is in it, and what they have finished in this path. Nothing from their other paths."""
    here, path = _here(group), _path(group.path)
    done: dict[int, list[str]] = {m.user_id: [] for m in here}
    recent = []
    if path:
        ticks = select(Completion).where(Completion.user_id.in_(done), Completion.url.in_(_keys(path))).order_by(Completion.done_at.desc(), Completion.url)
        for tick in db.scalars(ticks):
            done[tick.user_id].append(tick.url)
            if len(recent) < RECENT:
                recent.append({"id": tick.user_id, "key": tick.url, "on": tick.done_at.astimezone().date()})
    return _summary(group, user) | {
        "keeper": here[0].user_id == user.id, "recent": recent,
        "members": [
            {"id": m.user_id, "name": m.user.display_name, "you": m.user_id == user.id, "keeper": m is here[0], "done": done[m.user_id]} for m in here
        ],
    }


def _all():
    return select(Group).options(selectinload(Group.members).selectinload(Member.user))


def _find(db: DB, code: str) -> Group:
    group = db.scalar(_all().where(Group.code == code))
    if group is None or not _here(group):
        raise HTTPException(404, "There is no such group. Maybe everyone has finished and gone home.")
    return group


def _is_in(group: Group, user: User) -> bool:
    return any(m.user_id == user.id for m in _here(group))


def _kept_by(db: DB, code: str, user: User) -> Group:
    group = _find(db, code)
    if _here(group)[0].user_id != user.id:
        raise HTTPException(403, "Only the person who looks after the group can do that")
    return group


def _has_room(db: DB, user: User) -> None:
    mine = db.scalar(select(func.count()).select_from(Member).where(Member.user_id == user.id, Member.removed.is_(False)))
    if mine >= MOST_GROUPS:
        raise HTTPException(409, f"You are in {MOST_GROUPS} groups already. Leave one first, or learn to be in six places at once.")


@router.get("")
def groups(db: DB, user: MaybeUser):
    """Your own, and the ones that you could join. Instructors see them all, so that they can keep order."""
    shown = [_summary(g, user) for g in db.scalars(_all().order_by(Group.id.desc())) if _here(g)]
    staff = user is not None and user.is_staff
    return {
        "mine": [g for g in shown if g["member"]],
        "others": [g for g in shown if not g["member"] and _path(g["path"]) and (staff or g["open"] and not g["full"] and not g["removed"])],
    }


@router.post("", status_code=201)
def start_group(body: GroupIn, db: DB, user: CurrentUser):
    POSTS.use(user.id)
    if _path(body.path) is None:
        raise HTTPException(404, "That path is not on the site any more")
    _has_room(db, user)
    code = new_code(10)
    group = Group(code=code, name=body.name, path=body.path, pace=body.pace, open=body.open, stage=0, since=date.today())
    group.members.append(Member(user=user))
    db.add(group)
    db.commit()
    return _whole(group, db, user)


@router.get("/{code}")
def one_group(code: str, db: DB, user: MaybeUser):
    """Members see everything. Everyone else with the link sees enough to decide whether to join."""
    group = _find(db, code)
    return _whole(group, db, user) if user and _is_in(group, user) else _summary(group, user)


@router.post("/{code}/join")
def join(code: str, db: DB, user: CurrentUser):
    group = _find(db, code)
    if not _is_in(group, user):
        POSTS.use(user.id)
        if any(m.user_id == user.id for m in group.members):
            raise HTTPException(403, "You were taken out of this group. You can always start one of your own.")
        if len(_here(group)) >= MOST_MEMBERS:
            raise HTTPException(409, f"This group is full. {MOST_MEMBERS} people is a group, 9 is a crowd.")
        _has_room(db, user)
        group.members.append(Member(user=user))
        try:
            db.commit()
        except IntegrityError:  # a double click: the other one has just let them in
            db.rollback()
        db.expire_all()
        group = _find(db, code)
    return _whole(group, db, user)


@router.post("/{code}/leave", status_code=204)
def leave(code: str, db: DB, user: CurrentUser):
    """The next one in line looks after the group. When the last one leaves, it is gone."""
    group = _find(db, code)
    if mine := next((m for m in _here(group) if m.user_id == user.id), None):
        group.members.remove(mine)
        if all(m.removed for m in group.members):
            db.delete(group)
        db.commit()


@router.put("/{code}")
def change_group(code: str, body: GroupChange, db: DB, user: CurrentUser):
    group = _kept_by(db, code, user)
    if body.pace != group.pace or body.stage != _plan(group, _path(group.path))[0]:
        group.stage, group.since, group.pace = body.stage, date.today(), body.pace
    group.name, group.open = body.name, body.open
    db.commit()
    return _whole(group, db, user)


@router.delete("/{code}/members/{ident}")
def take_out(code: str, ident: int, db: DB, user: CurrentUser):
    group = _kept_by(db, code, user)
    member = next((m for m in _here(group) if m.user_id == ident), None)
    if member is None:
        raise HTTPException(404, "They are not in this group")
    if ident == user.id:
        raise HTTPException(422, "That is you. Leave the group instead.")
    member.removed = True
    db.commit()
    return _whole(group, db, user)


@router.delete("/{code}", status_code=204)
def close_group(code: str, db: DB, user: Staff):
    """For instructors, when a name or a group is out of line."""
    db.delete(_find(db, code))
    db.commit()
