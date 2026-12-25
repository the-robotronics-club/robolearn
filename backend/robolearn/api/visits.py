"""How often pages are opened, and where people stop. Counted without keeping anything about who they are.

The browser remembers what it has already reported (frontend/src/visits.ts), so the server only adds one to the total of a day.
No address, cookie, account or other mark of a visitor is stored with a count.

    visit                a browser that opened the site, once a day; again: one that had been here on an earlier day
    page:gallery         a page, once a day; also path:drones and challenge:hold-your-height
    open:https://...     a tutorial that was opened or played, once a day
    run:..., solved:...  a challenge that was tried or solved, once a day
    stage:drones/2       somebody opened or ticked something in stage 2 of a path for the first time; stage 0 is opening the path
"""

from __future__ import annotations

from datetime import date, datetime, time, timedelta

from fastapi import APIRouter, HTTPException, Query, Request
from sqlalchemy import func, insert, select, update
from sqlalchemy.exc import IntegrityError

from .. import catalog
from ..deps import DB, MaybeUser, Staff
from ..limits import VISITS
from ..models import Count, User
from ..schemas import CountIn

router = APIRouter(tags=["visits"])

PAGES = ("home", "start", "tutorials", "challenges", "gallery", "progress", "together")


def _countable() -> set[str]:
    """Everything that can be counted, so that nobody can fill the table with rubbish."""
    known = {"visit", "again", *(f"page:{p}" for p in PAGES)}
    for path in catalog.paths():
        known |= {f"path:{path.slug}", *(f"stage:{path.slug}/{i}" for i in range(len(path.stages) + 1))}
        known |= {f"open:{url}" for url in catalog.urls(path)}
    return known | {f"{word}:{slug}" for slug in catalog.challenges() for word in ("challenge", "run", "solved")}


def _add_one(db: DB, day: date, what: str) -> None:
    row = (Count.day == day, Count.what == what)
    for _ in range(3):  # somebody else may be adding the first one at this moment
        if db.execute(update(Count).where(*row).values(n=Count.n + 1).execution_options(synchronize_session=False)).rowcount:
            return
        try:
            with db.begin_nested():
                db.execute(insert(Count).values(day=day, what=what, n=1))
            return
        except IntegrityError:
            pass


@router.post("/visits", status_code=204)
def count(body: CountIn, db: DB, user: MaybeUser, request: Request):
    """Instructors do not count: they would mostly be counting themselves."""
    if user and user.is_staff:
        return
    try:
        VISITS.use(request.client.host)
    except HTTPException:
        return  # a visitor should not notice that we have stopped counting
    today = date.today()
    for what in sorted(set(body.what) & _countable()):
        _add_one(db, today, what)
    db.commit()


@router.get("/manage/visits")
def visits(db: DB, user: Staff, days: int = Query(28, ge=1, le=366)):
    today = date.today()
    first = today - timedelta(days=days - 1)
    daily: dict[date, dict[str, int]] = {}
    for day, what, n in db.execute(select(Count.day, Count.what, Count.n).where(Count.day >= first, Count.what.in_(("visit", "again")))):
        daily.setdefault(day, {})[what] = n
    totals = db.execute(select(Count.what, func.sum(Count.n)).where(Count.day >= first).group_by(Count.what))
    return {
        "since": db.scalar(select(func.min(Count.day))),
        "days": [
            {"day": day, "visits": daily.get(day, {}).get("visit", 0), "again": daily.get(day, {}).get("again", 0)}
            for day in (first + timedelta(days=i) for i in range(days))
        ],
        "counts": dict(totals.tuples().all()),
        "accounts": db.scalar(select(func.count(User.id)).where(User.created_at >= datetime.combine(first, time()).astimezone())),
    }
