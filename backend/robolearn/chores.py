"""What the server does by itself while it runs: a backup of the database every day, a check of all links every week."""

from __future__ import annotations

import json
import logging
import os
import sqlite3
from contextlib import closing
from datetime import date, datetime, timedelta
from pathlib import Path
from threading import Event, Thread

from sqlalchemy import delete, select
from sqlalchemy.engine import make_url

from . import links, pictures
from .config import settings
from .db import SessionLocal, utcnow
from .models import Suggestion

log = logging.getLogger("robolearn.chores")

KEEP = 14  # backups
WEEK = timedelta(days=7)
NAME = "robolearn-????-??-??.db"


# ---------------------------------------------------------------- backups


def _backups() -> list[Path]:
    return sorted(settings.backup_dir.glob(NAME))


def back_up() -> Path:
    """Copies the database while the site is in use, checks the copy, and drops the oldest ones."""
    url = make_url(settings.database_url)
    if url.get_backend_name() != "sqlite" or not url.database:
        raise RuntimeError("Only an SQLite database is backed up here. Use the tools of your database instead.")
    folder = settings.backup_dir
    folder.mkdir(parents=True, exist_ok=True)
    target = folder / f"robolearn-{date.today().isoformat()}.db"
    draft = target.with_suffix(".tmp")
    # It holds accounts, so only the owner of the site may read it.
    os.close(os.open(draft, os.O_CREAT | os.O_TRUNC | os.O_WRONLY, 0o600))
    os.chmod(draft, 0o600)
    with closing(sqlite3.connect(f"{Path(url.database).resolve().as_uri()}?mode=ro", uri=True)) as live, closing(sqlite3.connect(draft)) as copy:
        live.backup(copy)
        copy.execute("PRAGMA journal_mode=DELETE")  # keeps the copy in a single file
        if (state := copy.execute("PRAGMA quick_check").fetchone()[0]) != "ok":
            raise RuntimeError(f"The backup is damaged: {state}")
    os.replace(draft, target)
    for old in _backups()[:-KEEP]:
        old.unlink()
    pictures.back_up(folder / "pictures", KEEP)
    return target


def last_backup() -> dict | None:
    kept = _backups()
    if not kept:
        return None
    return {"at": datetime.fromtimestamp(kept[-1].stat().st_mtime).astimezone(), "kept": len(kept)}


# ---------------------------------------------------------------- links


def _report() -> Path:
    return settings.data_dir / "links.json"


def last_check() -> dict | None:
    """{"at", "working", "broken", "unsure": [{"title", "url", "why"}]}"""
    try:
        return json.loads(_report().read_text(encoding="utf-8"))
    except (OSError, ValueError):
        return None


def check_links(stop: Event | None = None) -> dict | None:
    """Opens every link, and puts the broken ones under Manage > Suggestions. None if this computer seems offline."""
    results = list(links.check_all(stop))
    if stop and stop.is_set() or sum(state == "ok" for state, *_ in results) * 2 < len(results):
        return None
    # Asked twice, some minutes apart, because a site can have a bad moment.
    broken = {}
    if suspects := [(title, url) for state, _, title, url in results if state == "broken"]:
        if (stop or Event()).wait(PAUSE):
            return None
        broken = {url: again[1] for _, url in suspects if (again := links.check(url))[0] == "broken"}
    with SessionLocal() as db:
        found = Suggestion.automatic.is_(True)
        db.execute(delete(Suggestion).where(found, Suggestion.url.not_in(broken)))
        known = set(db.scalars(select(Suggestion.url).where(found)))
        db.add_all(Suggestion(kind="problem", url=url, note=why, automatic=True) for url, why in broken.items() if url not in known)
        db.commit()
    unsure = [{"title": title, "url": url, "why": why} for state, why, title, url in results if state == "unsure"]
    report = {"at": utcnow().isoformat(), "working": len(results) - len(broken) - len(unsure), "broken": len(broken), "unsure": unsure}
    draft = _report().with_suffix(".tmp")
    draft.write_text(json.dumps(report, ensure_ascii=False), encoding="utf-8")
    os.replace(draft, _report())
    return report


# ---------------------------------------------------------------- when


START, EVERY, PAUSE = 60, 900, 120  # seconds


def do_due(stop: Event) -> None:
    """Does what is due. A computer that was asleep at night catches up when it wakes."""
    if not (settings.backup_dir / f"robolearn-{date.today().isoformat()}.db").exists():
        log.info("backup saved: %s", back_up())
        log.info("pictures that nobody uses any more: %d removed", pictures.tidy())
    last = last_check()
    if last is None or datetime.fromisoformat(last["at"]) < utcnow() - WEEK:
        report = check_links(stop)
        log.info("links checked: %s", report and {k: v for k, v in report.items() if k != "unsure"})


def _loop(stop: Event) -> None:
    wait = START
    while not stop.wait(wait):
        try:
            do_due(stop)
        except Exception:  # a full disk or a broken file must not end the loop
            log.exception("a chore failed; trying again later")
        wait = EVERY


def start() -> Event:
    """Runs in the background until the returned event is set."""
    stop = Event()
    Thread(target=_loop, args=(stop,), name="chores", daemon=True).start()
    return stop
