"""Reads and writes content/: one YAML file per learning path, one JSON file per YouTube playlist, and two files,
YAML and Python, per challenge.

The files are the only copy: editing one, by hand or from the Manage page, changes the site at once.
"""

from __future__ import annotations

import json
import os
import re
import threading
from collections.abc import Callable
from pathlib import Path

import yaml
from pydantic import ValidationError

from .config import settings
from .schemas import Challenge, LearningPath, Playlist, Video

_lock = threading.Lock()
_cache: dict[str, tuple[tuple, object]] = {}


class CatalogError(RuntimeError):
    pass


class _Dumper(yaml.SafeDumper):
    pass


def _list(dumper: _Dumper, values: list):
    """Short lists of words, such as tools, stay on one line."""
    short = all(isinstance(v, str) for v in values) and sum(map(len, values)) < 80
    return dumper.represent_sequence("tag:yaml.org,2002:seq", values, flow_style=short)


_Dumper.add_representer(list, _list)


def _files(folder: str, pattern: str, build: Callable[[list[Path]], object]):
    """build(files), done again only after one of the files changes."""
    files = sorted((settings.content_dir / folder).glob(pattern))
    stamp = tuple((f.name, (s := f.stat()).st_mtime_ns, s.st_size) for f in files)
    with _lock:
        if folder not in _cache or _cache[folder][0] != stamp:
            _cache[folder] = (stamp, build(files))
        return _cache[folder][1]


def _write(target: Path, text: str) -> None:
    target.parent.mkdir(parents=True, exist_ok=True)
    draft = target.with_suffix(".tmp")
    draft.write_text(text, encoding="utf-8")
    os.replace(draft, target)  # readers see the old file or the new one, never half of one


# ---------------------------------------------------------------- paths


def read(path: Path) -> LearningPath:
    try:
        doc = LearningPath.model_validate(yaml.safe_load(path.read_text(encoding="utf-8")))
    except (yaml.YAMLError, ValidationError) as exc:
        raise CatalogError(f"{path.name}: {exc}") from exc
    if doc.slug != path.stem:
        raise CatalogError(f"{path.name}: the slug is '{doc.slug}', but it must match the file name")
    return doc


def paths() -> list[LearningPath]:
    """Every path in display order."""
    return _files("paths", "*.yaml", lambda fs: sorted(map(read, fs), key=lambda p: (p.position, p.title)))


def get(slug: str) -> LearningPath | None:
    return next((p for p in paths() if p.slug == slug), None)


def save(doc: LearningPath) -> None:
    data = doc.model_dump(exclude_defaults=True) | {"slug": doc.slug, "position": doc.position}
    ordered = {key: data[key] for key in ("slug", "title", "summary", "position", "shelf", "stages") if key in data}
    text = yaml.dump(ordered, Dumper=_Dumper, sort_keys=False, allow_unicode=True, width=1000)
    _write(settings.content_dir / "paths" / f"{doc.slug}.yaml", text)


def delete(slug: str) -> None:
    (settings.content_dir / "paths" / f"{slug}.yaml").unlink(missing_ok=True)


# ---------------------------------------------------------------- playlists


def _read_playlist(path: Path) -> list[Video]:
    try:
        return Playlist.model_validate_json(path.read_text(encoding="utf-8")).videos
    except ValidationError as exc:
        raise CatalogError(f"{path.name}: {exc}") from exc


def playlists() -> dict[str, list[Video]]:
    """The videos of every playlist, by its YouTube id."""
    return _files("playlists", "*.json", lambda files: {f.stem: _read_playlist(f) for f in files})


def playlist_id(url: str) -> str | None:
    match = re.fullmatch(r"https://www\.youtube\.com/playlist\?list=([\w-]{12,60})", url)
    return match and match[1]


def save_playlist(listed: str, videos: list[Video]) -> None:
    lines = [json.dumps(v.model_dump(exclude_defaults=True), ensure_ascii=False) for v in videos]
    text = '{"videos": [\n' + ",\n".join(lines) + "\n]}\n"  # a line per video keeps diffs readable
    _write(settings.content_dir / "playlists" / f"{listed}.json", text)


# ---------------------------------------------------------------- challenges


def _read_challenges(files: list[Path]) -> dict[str, tuple[Challenge, str]]:
    found = {}
    for file in (f for f in files if f.suffix == ".yaml"):
        check = file.with_suffix(".py")
        try:
            doc = Challenge.model_validate(yaml.safe_load(file.read_text(encoding="utf-8")))
            compile(source := check.read_text(encoding="utf-8"), check.name, "exec")
        except (yaml.YAMLError, ValidationError, SyntaxError, OSError) as exc:
            raise CatalogError(f"{file.name}: {exc}") from exc
        if doc.slug != file.stem:
            raise CatalogError(f"{file.name}: the slug is '{doc.slug}', but it must match the file name")
        found[doc.slug] = (doc, source)
    return found


def challenges() -> dict[str, tuple[Challenge, str]]:
    """Every challenge with the source of its check. That code only ever runs in the browsers of learners."""
    return _files("challenges", "*.[yp]*", _read_challenges)


# ---------------------------------------------------------------- what can be ticked


def urls(path: LearningPath) -> set[str]:
    return {t.url for s in path.stages for t in s.tutorials}


def written(path: LearningPath) -> set[str]:
    """The tutorials in a path that members wrote on this site."""
    return {url for url in urls(path) if url.startswith("/")}


def project_keys(path: LearningPath) -> set[str]:
    return {f"project:{path.slug}/{s.project.slug}" for s in path.stages if s.project}


def challenge_keys() -> set[str]:
    return {f"challenge:{slug}" for slug in challenges()}


def tickable() -> set[str]:
    """Tutorials, projects, challenges, and the single videos of each playlist."""
    known: set[str] = set()
    for path in paths():
        known |= urls(path) | project_keys(path)
    for listed in filter(None, map(playlist_id, list(known))):
        known |= {f"https://www.youtube.com/watch?v={v.id}" for v in playlists().get(listed, [])}
    return known | challenge_keys()
