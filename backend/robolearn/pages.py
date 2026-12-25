"""What WhatsApp, Instagram and other apps show when someone shares a link to the site.

They read the page without running it, so the title and picture have to be in the HTML that the server sends.
"""

from __future__ import annotations

import re
from html import escape

from . import catalog
from .config import settings

PICTURE = "/preview.png"
_TITLES = {"tutorials": "All tutorials", "gallery": "Project gallery", "challenges": "Challenges"}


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
    told = re.search(r'<meta name="description" content="([^"]*)', index)
    tags = {
        "og:type": "website", "og:site_name": escape(settings.site_name), "og:title": shown[1] if shown else "",
        "og:description": told[1] if told else "", "og:url": escape(f"{site}/{path}"), "og:image": escape(site + PICTURE),
        "og:image:width": "1200", "og:image:height": "630", "og:image:alt": escape(f"{settings.site_name}, by The Robotronics Club, IIT Mandi"),
    }
    lines = [f'<meta property="{name}" content="{value}" />' for name, value in tags.items() if value]
    lines.append('<meta name="twitter:card" content="summary_large_image" />')
    return index.replace("</head>", "    " + "\n    ".join(lines) + "\n  </head>", 1)
