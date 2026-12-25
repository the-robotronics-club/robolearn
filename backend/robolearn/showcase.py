"""The sites that the project gallery takes links from, and what each page says about a project.

Only the sites in this list are ever contacted, and only on addresses that look like a project page, so nobody
can use the gallery to make the server open something else. To allow another site, add a line to SITES.
"""

from __future__ import annotations

import re
import urllib.error
import urllib.parse
import urllib.request
from dataclasses import dataclass
from html.parser import HTMLParser

from . import links

AGENT = {"User-Agent": "Mozilla/5.0 (compatible; robolearn-gallery)"}
MOST = 3_000_000  # bytes of a page to read


@dataclass(frozen=True)
class Site:
    name: str
    host: str  # with www. if the site uses it; links may leave it out
    path: str  # what the address of a project looks like; "by" is the maker, "name" the project
    pictures: str = ""  # where its pictures are kept; without it, the picture is a plain tile
    small: str = ""  # added to the address of a picture, to get a small one instead of the original
    strip: str = ""  # parts of the page's title that are not the title of the project
    kind: str = ""  # og:type of a project page, for sites where other pages look the same
    read: bool = True  # False: it turns servers away, so members type the title themselves
    end: str = ""  # the site's own addresses end like this


_W = r"[\w.-]+"
SITES = (
    Site("Instructables", "www.instructables.com", r"/(?:id/)?[\w-]{3,200}", r"content\.instructables\.com", small="auto=webp&frame=1&width=600", kind="article", end="/"),
    Site("GitHub", "github.com", rf"/(?P<by>[\w-]+)/(?P<name>{_W})(?:/(?:tree|blob)/[\w./-]+)?", r"opengraph\.githubassets\.com|repository-images\.githubusercontent\.com", kind="object"),
    Site("YouTube", "www.youtube.com", ""),
    Site("Hackster", "www.hackster.io", r"/(?P<by>[\w-]+)/[\w-]{5,200}", r"hackster\.imgix\.net", small="auto=compress&w=600&h=450&fit=min&fm=jpg", kind="article"),
    Site("Arduino Project Hub", "projecthub.arduino.cc", r"/(?P<by>[\w-]+)/[\w-]{5,200}", r"projects\.arduinocontent\.cc"),
    Site("Hackaday.io", "hackaday.io", r"/project/\d+[\w-]*", r"cdn\.hackaday\.io"),
    Site("Thingiverse", "www.thingiverse.com", r"/thing:\d+", r"(?:resize|cdn)\.thingiverse\.com", strip=r"^Thingiverse - .*"),
    Site("Tinkercad", "www.tinkercad.com", r"/things/[\w-]+", r"[\w.-]+\.tinkercad\.com", strip=r"^(?:Circuit|3D) design | - Tinkercad$"),
    Site("Wokwi", "wokwi.com", r"/projects/\d+", r"thumbs\.wokwi\.com", strip=r"^Project Not Found.*| - Wokwi .*$"),
    Site("Hugging Face", "huggingface.co", rf"/(?:spaces/|datasets/)?(?P<by>{_W})/(?P<name>{_W})", r"cdn-thumbnails\.huggingface\.co"),
    Site("GitLab", "gitlab.com", rf"/(?P<by>{_W})(?:/{_W})*/(?P<name>{_W})", kind="object"),
    Site("Codeberg", "codeberg.org", rf"/(?P<by>{_W})/(?P<name>{_W})", r"codeberg\.org", kind="object"),
    Site("Vimeo", "vimeo.com", r"/\d+", r"i\.vimeocdn\.com"),
    Site("Printables", "www.printables.com", r"/(?:[a-z]{2}/)?model/\d+[\w-]*", read=False),
    Site("MakerWorld", "makerworld.com", r"/(?:[a-z]{2}/)?models/\d+[\w-]*", read=False),
    Site("GrabCAD", "grabcad.com", r"/library/[\w-]+", read=False),
    Site("Devpost", "devpost.com", r"/software/[\w-]+", read=False),
    Site("LinkedIn", "www.linkedin.com", r"/(?:posts|pulse|feed/update)/[\w:%.-]+", read=False),
    Site("Instagram", "www.instagram.com", r"/(?:[\w.]+/)?(?:p|reel|tv)/[\w-]+", read=False),
)
NAMES = tuple(s.name for s in SITES)


def place(url: str) -> tuple[Site, str] | None:
    """The site and the plain address of a project, or None if the link leads anywhere else."""
    if (video := links.youtube(url)):
        return next(s for s in SITES if s.name == "YouTube"), video["url"]
    try:
        parts = urllib.parse.urlsplit(url.strip())
    except ValueError:
        return None
    host, path = parts.netloc.lower().removeprefix("www."), parts.path.rstrip("/")
    site = next((s for s in SITES if s.host.removeprefix("www.") == host and s.path), None)
    if parts.scheme not in ("http", "https") or site is None or not re.fullmatch(site.path, path, re.ASCII):
        return None
    if site.name == "Instructables":
        path = path.removeprefix("/id")  # an old form of the same address
    return site, f"https://{site.host}{path.removesuffix('.git')}{site.end}"


class _SameSite(urllib.request.HTTPRedirectHandler):
    """Follows a redirect only to a project on the same site."""

    def redirect_request(self, req, fp, code, msg, headers, newurl):
        before, after = place(req.full_url), place(newurl)
        if before is None or after is None or before[0] != after[0]:
            raise urllib.error.HTTPError(newurl, 404, "leads somewhere else", headers, fp)
        return super().redirect_request(req, fp, code, msg, headers, newurl)

    http_error_308 = urllib.request.HTTPRedirectHandler.http_error_301  # Python 3.10 does not know this one


_opener = urllib.request.build_opener(_SameSite)


class _Meta(HTMLParser):
    def __init__(self):
        super().__init__()
        self.found: dict[str, str] = {}

    def handle_starttag(self, tag, attrs):
        a = dict(attrs)
        if tag == "meta" and (name := a.get("property") or a.get("name")):
            self.found.setdefault(name, a.get("content") or "")


def _picture(site: Site, url: str) -> str:
    """The address of the picture, or nothing if it is not one that the site keeps itself."""
    url = url.replace("&amp;", "&")
    if site.small:
        url = f"{url.split('?')[0]}?{site.small}"
    parts = urllib.parse.urlsplit(url)
    fine = parts.scheme == "https" and site.pictures and re.fullmatch(site.pictures, parts.netloc)
    return url if fine and len(url) <= 500 and not re.search(r"[\s\"'<>\\]", url) else ""


def read(site: Site, url: str, html: str) -> dict | None:
    """{"title", "author", "image"} from the text of a page, or None if there is no project on it."""
    page = _Meta()
    page.feed(html)
    meta, parts = page.found, re.fullmatch(site.path, urllib.parse.urlsplit(url).path.rstrip("/"), re.ASCII)
    names = parts.groupdict() if parts else {}
    title, author = " ".join(meta.get("og:title", "").split()), names.get("by", "")
    if site.kind and meta.get("og:type") != site.kind:
        return None
    if site.strip:
        title = re.sub(site.strip, "", title)
    if site.name == "Thingiverse" and " by " in title:
        title, author = title.rsplit(" by ", 1)
    title = title and names.get("name", title)
    return {"title": title[:200], "author": author[:80], "image": _picture(site, meta.get("og:image", ""))} if title else None


def plain(url: str) -> dict:
    """What a link says by itself, for when the site does not let us read the page."""
    site, start = place(url)
    return {"url": start, "site": site.name, "title": "", "author": "", "image": ""}


def look_up(url: str) -> dict | None:
    """{"url", "site", "title", "author", "image"}. None: not a project on one of these sites, or an empty page.

    The title is empty if the site turns servers away. Raises HTTPError or another OSError if there is no answer.
    """
    found = place(url)
    if found is None:
        return None
    site, start = found
    if not site.read:
        return plain(url)
    if site.name == "YouTube":
        info = links.describe(start)
        picture = f"https://i.ytimg.com/vi/{info['cover']}/mqdefault.jpg" if info["cover"] else ""
        return plain(url) | {"title": info["title"], "author": info["source"], "image": picture}
    with _opener.open(urllib.request.Request(start, headers=AGENT), timeout=15) as response:
        end = (place(response.geturl()) or found)[1]
        about = read(site, end, response.read(MOST).decode(errors="replace"))
    return about and plain(end) | about
