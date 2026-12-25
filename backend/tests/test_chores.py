import sqlite3
from datetime import date, timedelta
from threading import Event

import pytest

from robolearn import catalog, chores, links
from robolearn.config import settings


@pytest.fixture
def checked(monkeypatch):
    """checked[address] = (state, why) is what the link check finds. Everything else works."""
    found = {}
    monkeypatch.setattr(links, "check", lambda url: found.get(url, ("ok", "")))
    monkeypatch.setattr(chores, "PAUSE", 0)
    return found


def drone_link(n=0):
    return [t.url for s in catalog.get("drones").stages for t in s.tutorials][n]


def test_a_backup_can_be_used(client_for):
    name = client_for().username
    copy = chores.back_up()
    assert copy.stat().st_mode & 0o777 == 0o600
    with sqlite3.connect(copy) as db:
        assert db.execute("select count(*) from users where username = ?", (name,)).fetchone() == (1,)
    assert not list(settings.backup_dir.glob("*.tmp")) and not list(settings.backup_dir.glob("*-wal"))


def test_old_backups_go_and_other_files_stay(client_for):
    chores.back_up()
    for days in range(1, 20):
        (settings.backup_dir / f"robolearn-{date.today() - timedelta(days=days)}.db").write_bytes(b"")
    (settings.backup_dir / "robolearn-before-the-exam.db").write_bytes(b"mine")
    chores.back_up()
    kept = sorted(f.name for f in settings.backup_dir.glob("robolearn-2*.db"))
    assert len(kept) == chores.KEEP and kept[-1] == f"robolearn-{date.today()}.db"
    assert (settings.backup_dir / "robolearn-before-the-exam.db").exists()
    assert client_for("instructor").get("/api/manage/upkeep").json()["backup"]["kept"] == chores.KEEP


def test_broken_links_reach_the_instructors(client_for, checked):
    teacher, url, blocked = client_for("instructor"), drone_link(), drone_link(1)
    checked[url], checked[blocked] = ("broken", "not found (404)"), ("unsure", "the site answered 403")
    mine = lambda: [e for e in teacher.get("/api/manage/suggestions").json() if e["url"] == url]  # noqa: E731
    report = chores.check_links()
    assert report["broken"] == 1 and [x["url"] for x in report["unsure"]] == [blocked]
    assert teacher.get("/api/manage/upkeep").json()["links"] == report
    chores.check_links()
    (entry,) = mine()
    assert [(m["by"], m["note"]) for m in entry["messages"]] == [("Weekly link check", "not found (404)")], "reported once"
    checked.clear()
    chores.check_links()
    assert mine() == [], "it works again"


def test_a_short_failure_is_not_reported(monkeypatch, checked):
    answers = iter([("broken", "not found (404)")])
    bad = drone_link()
    monkeypatch.setattr(links, "check", lambda url: next(answers, ("ok", "")) if url == bad else ("ok", ""))
    assert chores.check_links()["broken"] == 0


def test_nothing_is_concluded_while_offline(monkeypatch, checked):
    chores.check_links()
    before = chores.last_check()
    monkeypatch.setattr(links, "check", lambda url: ("unsure", "no answer"))
    assert chores.check_links() is None
    assert chores.last_check() == before


def test_the_check_stops_with_the_server(monkeypatch):
    def fail(url):
        raise AssertionError("asked after the server was stopped")

    monkeypatch.setattr(links, "check", fail)
    stop = Event()
    stop.set()
    assert chores.check_links(stop) is None


def test_chores_are_done_when_due(monkeypatch):
    done = []
    monkeypatch.setattr(chores, "back_up", lambda: done.append("backup"))
    monkeypatch.setattr(chores, "check_links", lambda stop: done.append("links"))
    monkeypatch.setattr(chores, "last_check", lambda: None)
    for old in settings.backup_dir.glob("robolearn-2*.db"):
        old.unlink()
    chores.do_due(Event())
    assert done == ["backup", "links"]
    monkeypatch.undo()
    monkeypatch.setattr(links, "check", lambda url: ("ok", ""))
    chores.back_up(), chores.check_links()
    monkeypatch.setattr(chores, "back_up", lambda: done.append("again"))
    monkeypatch.setattr(chores, "check_links", lambda stop: done.append("again"))
    chores.do_due(Event())
    assert done == ["backup", "links"], "not twice"


def test_shared_links_have_a_title_and_a_picture(anon, monkeypatch, tmp_path):
    from robolearn import pages

    index = '<html><head><title>RoboLearn</title>\n<meta name="description" content="Usual." />\n</head><body></body></html>'
    page = pages.with_preview(index, "paths/drones", "https://club.example")
    path = catalog.get("drones")
    assert f'<meta property="og:title" content="{path.title} · RoboLearn" />' in page and f"<title>{path.title} · RoboLearn</title>" in page
    assert '<meta property="og:image" content="https://club.example/preview.png" />' in page
    assert '<meta property="og:url" content="https://club.example/paths/drones" />' in page
    solve = catalog.challenges()["hold-your-height"][0]
    assert f'<meta property="og:title" content="{solve.title} · RoboLearn" />' in pages.with_preview(index, "challenges/hold-your-height", "https://club.example")
    assert '<meta property="og:title" content="Challenges · RoboLearn" />' in pages.with_preview(index, "challenges", "https://club.example")
    for other in ("", "paths/nowhere", "challenges/nowhere", "progress"):
        assert '<meta property="og:title" content="RoboLearn" />' in pages.with_preview(index, other, "https://club.example")
    odd = pages.with_preview(index, 'x"><script>alert(1)</script>', 'https://a"><script>')
    assert "<script>" not in odd
