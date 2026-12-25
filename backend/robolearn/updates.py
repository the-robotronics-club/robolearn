"""Brings the paths, challenges and playlists of a new version to a server where instructors edit them too.

In Docker, the image has the files from GitHub, and the site reads and writes a copy in the data volume. A file that nobody
changed on the site follows the new version, and tutorials that members wrote stay in it. A file that an instructor changed is
theirs, and is left as it is.
"""

from __future__ import annotations

import hashlib
import json
import os
from collections.abc import Iterator
from pathlib import Path

import yaml
from pydantic import ValidationError

from . import catalog
from .config import settings
from .schemas import LearningPath

FOLDERS = ("paths", "challenges", "playlists")


def _path(file: Path) -> LearningPath | None:
    try:
        return LearningPath.model_validate(yaml.safe_load(file.read_text(encoding="utf-8"))) if file.parent.name == "paths" else None
    except (yaml.YAMLError, ValidationError, UnicodeDecodeError):
        return None


def _take_out(path: LearningPath) -> list[tuple[int, str, list]]:
    """Removes what members wrote from a path. Returns it with the number and title of its stage."""
    found = []
    for i, stage in enumerate(path.stages):
        if written := [t for t in stage.tutorials if t.url.startswith("/")]:
            stage.tutorials = [t for t in stage.tutorials if t not in written]
            found.append((i, stage.title, written))
    return found


def _put_back(path: LearningPath, found: list[tuple[int, str, list]]) -> None:
    """In the stage with the same title, or else with the same number."""
    for i, title, written in found:
        stage = next((s for s in path.stages if s.title == title), path.stages[min(i, len(path.stages) - 1)])
        stage.tutorials += written


def _print(file: Path) -> str:
    """The same for two files that say the same, apart from what members wrote. Saving on the site changes the layout."""
    data = file.read_bytes()
    if path := _path(file):
        _take_out(path)
        data = path.model_dump_json().encode()
    return hashlib.sha256(data).hexdigest()


def _prints(folder: Path) -> dict[str, str]:
    """{"paths/drones.yaml": ...}"""
    files = sorted(f for name in FOLDERS for f in (folder / name).glob("*") if f.suffix in (".yaml", ".json", ".py"))
    return {f.relative_to(folder).as_posix(): _print(f) for f in files}


def _write(target: Path, data: bytes) -> None:
    target.parent.mkdir(parents=True, exist_ok=True)
    draft = target.with_suffix(".tmp")
    draft.write_bytes(data)
    os.replace(draft, target)


def update_content(source: Path) -> Iterator[str]:
    """Yields a line about everything that changes, and about each new version that was not used."""
    folder = settings.content_dir
    if source.resolve() == folder.resolve():
        return
    record = settings.data_dir / "content.json"  # what the version before this one brought
    before: dict[str, str] = json.loads(record.read_text(encoding="utf-8")) if record.exists() else {}
    new, here = _prints(source), _prints(folder)
    for name, version in new.items():
        if version in (here.get(name), before.get(name)):
            continue  # nothing new, whatever has been done with it here
        if name in before and name not in here:
            yield f"{name}: left out, because it was deleted on the site"
        elif name in here and here[name] != before.get(name):
            yield f"{name}: the new version was not used, because it was changed on the site"
        else:
            old, path = _path(folder / name) if name in here else None, _path(source / name)
            if old and path and path.stages and (written := _take_out(old)):
                _put_back(path, written)
                catalog.save(path)
            else:
                _write(folder / name, (source / name).read_bytes())
            yield f"{name}: {'updated' if name in here else 'added'}"
    for name in before.keys() - new.keys():
        if here.get(name) != before[name]:
            continue
        if (path := _path(folder / name)) and _take_out(path):
            yield f"{name}: kept, because there are tutorials by members in it"
        else:
            (folder / name).unlink()
            yield f"{name}: removed"
    _write(record, json.dumps(new, indent=1).encode())
