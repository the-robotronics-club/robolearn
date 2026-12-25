"""Counting visits: the totals are right, and nothing in them points at a person."""

from datetime import date, timedelta
from threading import Thread

from robolearn import catalog, limits
from robolearn.db import SessionLocal
from robolearn.models import Count


def counted():
    with SessionLocal() as db:
        return {(c.day, c.what): c.n for c in db.query(Count)}


def test_visits_are_added_up(client_for, anon):
    teacher, student = client_for("instructor"), client_for()
    url = catalog.get("drones").stages[0].tutorials[0].url
    before = teacher.get("/api/manage/visits").json()
    seen = ["visit", "page:home", "path:drones", "stage:drones/0", "stage:drones/1", f"open:{url}", "run:hold-your-height"]
    for client in (anon, student):
        assert client.post("/api/visits", json={"what": seen + ["visit"]}).status_code == 204  # twice in one message is once
    anon.post("/api/visits", json={"what": ["visit", "again"]})
    after = teacher.get("/api/manage/visits").json()
    more = {k: n - before["counts"].get(k, 0) for k, n in after["counts"].items()}
    assert {k: n for k, n in more.items() if n} == {k: 2 for k in seen} | {"visit": 3, "again": 1}
    assert len(after["days"]) == 28 and after["days"][-1]["day"] == date.today().isoformat()
    assert after["days"][-1]["visits"] - before["days"][-1]["visits"] == 3 and after["accounts"] >= 2


def test_only_the_chosen_days_are_shown(client_for):
    teacher, today = client_for("instructor"), date.today()
    with SessionLocal() as db:
        db.add_all([Count(day=today - timedelta(days=6), what="page:gallery", n=5), Count(day=today - timedelta(days=7), what="page:gallery", n=100)])
        db.commit()
    now = counted().get((today, "page:gallery"), 0)
    assert teacher.get("/api/manage/visits?days=7").json()["counts"]["page:gallery"] == 5 + now
    assert teacher.get("/api/manage/visits?days=8").json()["counts"]["page:gallery"] == 105 + now
    assert teacher.get("/api/manage/visits").json()["since"] <= (today - timedelta(days=7)).isoformat()
    assert teacher.get("/api/manage/visits?days=0").status_code == 422


def test_rubbish_and_instructors_are_not_counted(client_for, anon):
    before = counted()
    rubbish = ["page:nowhere", "path:nowhere", "stage:drones/99", "stage:drones/-1", "open:https://example.com/", "Ada was here", "run:nothing"]
    assert anon.post("/api/visits", json={"what": rubbish}).status_code == 204
    assert client_for("instructor").post("/api/visits", json={"what": ["visit"]}).status_code == 204
    assert counted() == before
    assert anon.post("/api/visits", json={"what": ["visit"] * 51}).status_code == 422
    assert anon.post("/api/visits", json={"what": ["visit"], "who": "ada"}).status_code == 422


def test_only_instructors_see_them(client_for, anon):
    assert anon.get("/api/manage/visits").status_code == 401
    assert client_for().get("/api/manage/visits").status_code == 403


def test_nothing_about_the_visitor_is_kept():
    assert set(Count.__table__.columns.keys()) == {"day", "what", "n"}


def test_too_many_are_dropped_quietly(anon, monkeypatch):
    monkeypatch.setattr(limits.VISITS, "times", 2)
    before = counted().get((date.today(), "page:start"), 0)
    for _ in range(4):
        assert anon.post("/api/visits", json={"what": ["page:start"]}).status_code == 204
    assert counted()[date.today(), "page:start"] == before + 2


def test_visitors_at_the_same_moment_all_count(anon):
    before = counted().get((date.today(), "page:progress"), 0)
    crowd = [Thread(target=lambda: anon.post("/api/visits", json={"what": ["page:progress", "visit"]})) for _ in range(12)]
    [t.start() for t in crowd], [t.join() for t in crowd]
    assert counted()[date.today(), "page:progress"] == before + 12
