"""The pictures in tutorials that members write: files in data/pictures/, with a row in the database for each.

The browser makes a picture smaller and turns it into a JPEG before it sends it, which also drops the place where a photo was
taken. The name says how large the picture is, so that a page can keep room for it: 4k9x0q2m7r1t5w8z-1600x1200.jpg
"""

from __future__ import annotations

import os
import re
import shutil
import time
from datetime import timedelta
from pathlib import Path

from sqlalchemy import delete, select

from .config import settings
from .db import SessionLocal, utcnow
from .models import Lesson, Picture
from .schemas import PICTURE
from .security import new_code

LARGEST = 4096  # pixels on a side
DAY = 24 * 60 * 60


def _folder() -> Path:
    return settings.data_dir / "pictures"


def measure(data: bytes) -> tuple[int, int] | None:
    """The width and height of a JPEG, or None if it is something else."""
    if not data.startswith(b"\xff\xd8\xff"):
        return None
    at = 2
    while at + 9 <= len(data) and data[at] == 0xFF:
        kind = data[at + 1]
        if kind == 0xFF:  # padding
            at += 1
        elif 0xC0 <= kind <= 0xCF and kind not in (0xC4, 0xC8, 0xCC):  # the frame, which has the size
            height, width = int.from_bytes(data[at + 5:at + 7], "big"), int.from_bytes(data[at + 7:at + 9], "big")
            return (width, height) if width and height else None
        elif kind == 0x01 or 0xD0 <= kind <= 0xDA:  # the picture itself begins before we know its size
            return None
        else:
            at += 2 + int.from_bytes(data[at + 2:at + 4], "big")
    return None


def save(data: bytes, width: int, height: int) -> str:
    name = f"{new_code(16)}-{width}x{height}.jpg"
    _folder().mkdir(parents=True, exist_ok=True)
    (_folder() / name).write_bytes(data)
    return name


def find(name: str) -> Path | None:
    file = _folder() / name
    return file if re.fullmatch(PICTURE, name) and file.is_file() else None


def _files(folder: Path) -> list[Path]:
    return [f for f in folder.glob("*.jpg") if re.fullmatch(PICTURE, f.name)]


def tidy() -> int:
    """Removes pictures that are in no tutorial, a day after they were sent: by then their author has saved or changed their mind."""
    with SessionLocal() as db:
        used: set[str] = set()
        for text in db.execute(select(Lesson.draft, Lesson.live)):
            used |= {part["file"] for version in text if version for step in version["steps"] for part in step["parts"] if part["type"] == "picture"}
        old = set(db.scalars(select(Picture.name).where(Picture.created_at < utcnow() - timedelta(days=1)))) - used
        for name in old:
            db.execute(delete(Picture).where(Picture.name == name))
        db.commit()
        kept = set(db.scalars(select(Picture.name)))
    gone = [f for f in _files(_folder()) if f.name not in kept and f.stat().st_mtime < time.time() - DAY]
    for file in gone:
        file.unlink(missing_ok=True)
    return len(gone)


def back_up(folder: Path, days: int) -> None:
    """Copies new pictures. A copy stays for some days after its picture has been removed, as long as the database copies do."""
    folder.mkdir(mode=0o700, parents=True, exist_ok=True)
    for file in _files(_folder()):
        copy = folder / file.name
        if not copy.exists():
            draft = copy.with_suffix(".tmp")
            shutil.copyfile(file, draft)
            os.replace(draft, copy)
        os.utime(copy)  # the last time it was seen
    for copy in _files(folder):
        if copy.stat().st_mtime < time.time() - days * DAY:
            copy.unlink()
