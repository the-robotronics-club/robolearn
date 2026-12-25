"""Asks YouTube about videos and playlists, and checks that the tutorials are still online."""

from __future__ import annotations

import json
import re
import urllib.error
import urllib.parse
import urllib.request
from collections.abc import Iterator
from concurrent.futures import ThreadPoolExecutor
from threading import Event

from . import catalog
from .schemas import LearningPath, Video

AGENT = {"User-Agent": "Mozilla/5.0 (compatible; robolearn-link-check)"}
_HOSTS = {"youtube.com", "www.youtube.com", "m.youtube.com", "youtu.be"}


def youtube(url: str) -> dict | None:
    """{"kind", "id", "url"} for a YouTube video or playlist address, else None."""
    try:
        parts = urllib.parse.urlsplit(url)
    except ValueError:  # such as https://[oops
        return None
    if parts.scheme not in ("http", "https") or parts.hostname not in _HOSTS:
        return None
    query = urllib.parse.parse_qs(parts.query)
    if parts.path == "/playlist" and re.fullmatch(r"[\w-]{12,60}", listed := query.get("list", [""])[0]):
        return {"kind": "playlist", "id": listed, "url": f"https://www.youtube.com/playlist?list={listed}"}
    short = parts.hostname == "youtu.be" or parts.path.startswith(("/live/", "/shorts/"))
    video = parts.path.rstrip("/").rsplit("/", 1)[-1] if short else query.get("v", [""])[0]
    if re.fullmatch(r"[\w-]{11}", video):
        return {"kind": "video", "id": video, "url": f"https://www.youtube.com/watch?v={video}"}
    return None


def describe(url: str) -> dict | None:
    """Title, channel and picture of a YouTube link. Raises HTTPError if it is private, gone or not embeddable."""
    found = youtube(url)
    if found is None:
        return None
    ask = "https://www.youtube.com/oembed?" + urllib.parse.urlencode({"url": found["url"], "format": "json"})
    with urllib.request.urlopen(urllib.request.Request(ask, headers=AGENT), timeout=15) as response:
        info = json.load(response)
    cover = re.search(r"/vi/([\w-]{11})/", info.get("thumbnail_url", ""))
    return {
        "url": found["url"], "kind": found["kind"], "title": info["title"][:160], "source": info["author_name"][:60],
        "cover": cover.group(1) if cover else "",
    }


def _find(node, key: str) -> Iterator[dict]:
    """Every value stored under a key, at any depth."""
    if isinstance(node, dict):
        for name, value in node.items():
            if name == key:
                yield value
            else:
                yield from _find(value, key)
    elif isinstance(node, list):
        for value in node:
            yield from _find(value, key)


def _seconds(text: str) -> int:
    """1:02:03 -> 3723"""
    total = 0
    for part in text.split(":"):
        total = total * 60 + int(part)
    return total


def _parse_playlist(page: str) -> list[Video]:
    """The videos listed on a YouTube playlist page. YouTube shows the first 100."""
    start = re.search(r"var ytInitialData\s*=\s*", page)
    data = json.JSONDecoder().raw_decode(page, start.end())[0] if start else {}
    videos: dict[str, Video] = {}
    # A video without a running time is private, or has not been shown yet.
    for item in _find(data, "lockupViewModel"):
        ident = item.get("contentId", "")
        title = item.get("metadata", {}).get("lockupMetadataViewModel", {}).get("title", {}).get("content", "")
        badges = [b.get("text", "") for b in _find(item, "thumbnailBadgeViewModel")]
        times = [b for b in badges if re.fullmatch(r"(\d+:)?\d+:\d\d", b)]
        if re.fullmatch(r"[\w-]{11}", ident) and title and times:
            videos[ident] = Video(id=ident, title=title, seconds=_seconds(times[0]))
    for item in _find(data, "playlistVideoRenderer"):  # an older page that YouTube still uses for some playlists
        title = "".join(run.get("text", "") for run in item.get("title", {}).get("runs", []))
        if item.get("videoId") and title and item.get("lengthSeconds"):
            videos[item["videoId"]] = Video(id=item["videoId"], title=title, seconds=int(item["lengthSeconds"]))
    return list(videos.values())


def _playable(video: Video) -> Video | None:
    """The video with its embed flag set, or None if it is gone."""
    try:
        describe(f"https://www.youtube.com/watch?v={video.id}")
    except urllib.error.HTTPError as exc:
        if exc.code in (400, 404):
            return None
        return video.model_copy(update={"embed": exc.code not in (401, 403)})
    except (OSError, ValueError):
        pass
    return video


def playlist(listed: str, check: bool = True) -> list[Video]:
    """The videos in a playlist, asked from YouTube. With check, also finds out which play on other sites."""
    page = f"https://www.youtube.com/playlist?list={listed}&hl=en"
    for _ in range(3):  # now and then YouTube answers with a page that has no list in it
        with urllib.request.urlopen(urllib.request.Request(page, headers=AGENT), timeout=25) as response:
            videos = _parse_playlist(response.read().decode(errors="replace"))
        if videos:
            break
    if check:
        with ThreadPoolExecutor(12) as pool:
            videos = [v for v in pool.map(_playable, videos) if v]
    return videos


def length(videos: list[Video]) -> str:
    """5 videos, 1 h 11 min"""
    minutes = max(1, round(sum(v.seconds for v in videos) / 60))
    time = f"{minutes} min" if minutes < 60 else f"{minutes // 60} h" + (f" {minutes % 60} min" if minutes % 60 else "")
    return f"{len(videos)} video{'s' * (len(videos) != 1)}, {time}"


def add_playlists(doc: LearningPath) -> LearningPath:
    """Saves the video list of each new playlist in a path. Without one, a playlist is a single tick."""
    for t in (t for s in doc.stages for t in s.tutorials if t.kind == "playlist"):
        listed = catalog.playlist_id(t.url)
        if listed is None or listed in catalog.playlists():
            continue
        try:
            videos = playlist(listed)
        except (OSError, ValueError):
            continue
        if videos:
            catalog.save_playlist(listed, videos)
            t.length = length(videos)
    return doc


def update_playlists() -> Iterator[str]:
    """Asks YouTube for every playlist again. Yields a line about each one that changed or failed."""
    titles = {i: t.title for p in catalog.paths() for s in p.stages for t in s.tutorials
              if t.kind == "playlist" and (i := catalog.playlist_id(t.url))}

    def ask(listed: str) -> tuple[list[Video], str]:
        try:
            return playlist(listed), "YouTube listed no videos"
        except (OSError, ValueError) as exc:
            return [], str(exc)

    fresh: dict[str, list[Video]] = {}
    with ThreadPoolExecutor(3) as pool:
        for (listed, title), (videos, problem) in zip(titles.items(), pool.map(ask, titles), strict=True):
            before = catalog.playlists().get(listed, [])
            if not videos:
                yield f"{title}: kept as it was ({problem})"
                continue
            fresh[listed] = videos
            if videos != before:
                catalog.save_playlist(listed, videos)
                now, then = {v.id for v in videos}, {v.id for v in before}
                yield f"{title}: {length(videos)} ({len(now - then)} new, {len(then - now)} gone)"
    for path in catalog.paths():
        doc = path.model_copy(deep=True)
        for t in (t for s in doc.stages for t in s.tutorials):
            if t.kind == "playlist" and (videos := fresh.get(catalog.playlist_id(t.url) or "")):
                t.length = length(videos)
        if doc != path:
            catalog.save(doc)


def check(url: str, hops: int = 5) -> tuple[str, str]:
    """("ok" | "broken" | "unsure", explanation)"""
    try:
        if youtube(url):
            describe(url)
        else:
            with urllib.request.urlopen(urllib.request.Request(url, headers=AGENT), timeout=25) as response:
                response.read(1)
    except urllib.error.HTTPError as exc:
        if exc.code == 308 and hops:  # urllib only follows this kind of redirect from Python 3.11
            return check(urllib.parse.urljoin(url, exc.headers.get("Location", "")), hops - 1)
        if exc.code in (400, 401, 403, 404, 410) and youtube(url):
            return "broken", "private, deleted or not allowed to play on other sites"
        if exc.code in (404, 410):
            return "broken", f"not found ({exc.code})"
        return "unsure", f"the site answered {exc.code}, which often means that it blocks automated checks"
    except (OSError, ValueError) as exc:
        return "unsure", f"no answer: {getattr(exc, 'reason', exc)}"
    return "ok", ""


def check_all(stop: Event | None = None) -> Iterator[tuple[str, str, str, str]]:
    """(state, explanation, title, url) for every tutorial in every path. Once stop is set, the rest are skipped."""
    def one(url: str) -> tuple[str, str]:
        return ("unsure", "skipped") if stop and stop.is_set() else check(url)

    titles = {t.url: t.title for p in catalog.paths() for s in p.stages for t in s.tutorials if not t.url.startswith("/")}
    with ThreadPoolExecutor(12) as pool:
        for (url, title), (state, why) in zip(titles.items(), pool.map(one, titles), strict=True):
            yield state, why, title, url
