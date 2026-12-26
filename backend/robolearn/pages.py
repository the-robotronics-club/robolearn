"""What WhatsApp, Instagram and other apps show when someone shares a link to the site.

They read the page without running it, so the title and picture have to be in the HTML that the server sends.
"""

from __future__ import annotations

import re
from html import escape

from sqlalchemy import select

from . import catalog
from .config import settings
from .db import SessionLocal
from .models import Group, Lesson

PICTURE = "/preview.png"
_TITLES = {"tutorials": "All tutorials", "gallery": "Project gallery", "challenges": "Challenges", "start": "Where do I start?", "together": "Learn together", "write": "Write a tutorial", "privacy": "Privacy", "terms": "Terms"}


def _lesson(path: str) -> dict | None:
    """What readers see of a tutorial that a member wrote."""
    with SessionLocal() as db:
        return db.scalar(select(Lesson.live).where(Lesson.code == path.removeprefix("tutorials/").rstrip("/")))


def _about(path: str) -> tuple[str, str]:
    """(title, description) of a page; empty where the usual ones will do."""
    if path.startswith("paths/"):
        try:
            found = catalog.get(path.removeprefix("paths/").rstrip("/"))
        except catalog.CatalogError:
            found = None
        return (found.title, found.summary) if found else ("", "")
    if path.startswith("challenges/"):
        try:
            solve = catalog.challenges().get(path.removeprefix("challenges/").rstrip("/"))
        except catalog.CatalogError:
            solve = None
        return (solve[0].title, solve[0].brief) if solve else ("", "")
    if path == "challenges":
        return _TITLES[path], "Small robot problems that check themselves. Write a few lines of Python and watch what the robot makes of them."
    if path.startswith("together/"):
        with SessionLocal() as db:
            group = db.scalar(select(Group).where(Group.code == path.removeprefix("together/").rstrip("/")))
        return (f"Join “{group.name}”", "Take a robotics path together, a stage at a time. No rankings, no exams, some robots.") if group else ("", "")
    if path.startswith("tutorials/"):
        lesson = _lesson(path)
        return (lesson["title"], lesson["note"]) if lesson else ("", "")
    if path == "write":
        return _TITLES[path], "You made it work. Tell the next person how, before you forget which wire it was."
    if path == "together":
        return _TITLES[path], "Take a path with a few friends. You see how the others are getting on, and nobody gets a medal."
    if path == "start":
        return _TITLES[path], "Three quick questions, and we’ll tell you which robot to start with."
    if path == "gallery":
        return _TITLES[path], "Robots, drones and code that members of The Robotronics Club, IIT Mandi have built, against all odds."
    return _TITLES.get(path, ""), ""


def with_preview(index: str, path: str, site: str) -> str:
    """index.html with the title, description and picture of one page. site is such as https://example.org"""
    title, text = _about(path)
    if title:
        index = re.sub(r"<title>.*?</title>", lambda _: f"<title>{escape(f'{title} · {settings.site_name}')}</title>", index, count=1, flags=re.S)
    if text:
        index = re.sub(r'(<meta name="description" content=")[^"]*', lambda m: m[1] + escape(text), index, count=1)
    shown = re.search(r"<title>(.*?)</title>", index, re.S)
    picture, sizes = PICTURE, {"og:image:width": "1200", "og:image:height": "630"}
    if path.startswith("tutorials/") and (lesson := _lesson(path)):
        own = (p["file"] for s in lesson["steps"] for p in s["parts"] if p["type"] == "picture")
        if name := next(own, None):
            width, height = name[:-4].rsplit("-", 1)[1].split("x")
            picture, sizes = f"/api/pictures/{name}", {"og:image:width": width, "og:image:height": height}
    told = re.search(r'<meta name="description" content="([^"]*)', index)
    tags = {
        "og:type": "website", "og:site_name": escape(settings.site_name), "og:title": shown[1] if shown else "",
        "og:description": told[1] if told else "", "og:url": escape(f"{site}/{path}"), "og:image": escape(site + picture), **sizes,
        "og:image:alt": escape(title if picture != PICTURE else f"{settings.site_name}, by The Robotronics Club, IIT Mandi"),
    }
    lines = [f'<meta property="{name}" content="{value}" />' for name, value in tags.items() if value]
    lines.append('<meta name="twitter:card" content="summary_large_image" />')
    return index.replace("</head>", "    " + "\n    ".join(lines) + "\n  </head>", 1)
