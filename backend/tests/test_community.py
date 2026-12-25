import io
import urllib.error

import pytest
from fastapi.testclient import TestClient

from robolearn import catalog, showcase
from robolearn.main import app

KEY, OTHER = sorted(catalog.project_keys(catalog.get("drones")))[:2]
GITHUB = """<html><head><meta property="og:type" content="object" />
<meta property="og:title" content="GitHub - ada/robot-arm: An arm &amp; a hand" />
<meta property="og:image" content="https://opengraph.githubassets.com/1/ada/robot-arm" /></head></html>"""


@pytest.fixture
def web(monkeypatch):
    """web[address] is the page that a site sends, or the error it gives. Nothing really goes out."""
    pages = {}

    def fetch(request, timeout):
        page = pages.get(request.full_url)
        if page is None:
            raise urllib.error.HTTPError(request.full_url, 404, "Not Found", {}, None)
        if isinstance(page, Exception):
            raise page
        answer = io.BytesIO(page.encode())
        answer.geturl = lambda: request.full_url
        return answer

    monkeypatch.setattr(showcase._opener, "open", fetch)
    return pages


# ---------------------------------------------------------------- passwords


def test_changing_a_password(client_for, anon):
    here = client_for()
    elsewhere = TestClient(app)
    form = {"username": here.username, "password": "correct horse"}
    elsewhere.post("/api/auth/login", json=form)
    change = {"current": "correct horse", "password": "battery staple"}
    assert anon.post("/api/auth/password", json=change).status_code == 401
    assert here.post("/api/auth/password", json=change | {"current": "wrong"}).status_code == 422
    assert here.post("/api/auth/password", json=change | {"password": "short"}).status_code == 422
    assert here.post("/api/auth/password", json=change).status_code == 204
    assert here.get("/api/auth/me").json()["username"] == here.username, "this device stays signed in"
    assert elsewhere.get("/api/auth/me").json() is None, "other devices do not"
    assert anon.post("/api/auth/login", json=form).status_code == 401
    assert anon.post("/api/auth/login", json=form | {"password": "battery staple"}).status_code == 200


def test_guessing_the_current_password_is_slowed_down(client_for):
    here = client_for()
    codes = [here.post("/api/auth/password", json={"current": f"guess {i}", "password": "battery staple"}).status_code for i in range(11)]
    assert codes == [422] * 10 + [429]


def test_a_reset_link_works_once(client_for, anon):
    admin, teacher, student = client_for("admin"), client_for("instructor"), client_for()
    page = f"/api/manage/people/{student.username}/reset"
    assert teacher.post(page).status_code == 403 and student.post(page).status_code == 403
    first, second = admin.post(page).json()["token"], admin.post(page).json()["token"]
    new = {"password": "battery staple"}
    assert anon.post("/api/auth/reset", json=new | {"token": first}).status_code == 410, "only the last link counts"
    assert anon.post("/api/auth/reset", json=new | {"token": second}).json()["username"] == student.username
    assert anon.get("/api/auth/me").json()["username"] == student.username
    assert student.get("/api/auth/me").json() is None, "whoever was signed in is signed out"
    assert TestClient(app).post("/api/auth/reset", json=new | {"token": second}).status_code == 410
    assert admin.post(f"/api/manage/people/{admin.username}/reset").status_code == 422
    assert admin.post("/api/manage/people/nobody/reset").status_code == 404


def test_a_reset_link_ends(client_for, anon, monkeypatch):
    from datetime import timedelta

    from robolearn.api import auth
    from robolearn.db import utcnow

    admin, student = client_for("admin"), client_for()
    page = f"/api/manage/people/{student.username}"
    form = {"token": admin.post(f"{page}/reset").json()["token"], "password": "battery staple"}
    monkeypatch.setattr(auth, "utcnow", lambda: utcnow() + timedelta(hours=25))
    assert anon.post("/api/auth/reset", json=form).status_code == 410
    monkeypatch.undo()
    admin.patch(page, json={"is_active": False})
    assert admin.post(f"{page}/reset").status_code == 422
    admin.patch(page, json={"is_active": True})
    assert anon.post("/api/auth/reset", json=form).status_code == 410, "suspending an account ends its link"


# ---------------------------------------------------------------- gallery


LINKS = [
    ("https://www.instructables.com/id/My-Robot/?utm=1", "Instructables", "https://www.instructables.com/My-Robot/"),
    ("http://github.com/ada/robot-arm.git", "GitHub", "https://github.com/ada/robot-arm"),
    ("https://github.com/club/robots/tree/main/arm", "GitHub", "https://github.com/club/robots/tree/main/arm"),
    ("https://youtu.be/QoNkpnpvEqc?t=4", "YouTube", "https://www.youtube.com/watch?v=QoNkpnpvEqc"),
    ("https://hackster.io/ada/line-follower-e5113a", "Hackster", "https://www.hackster.io/ada/line-follower-e5113a"),
    ("https://projecthub.arduino.cc/ada/robot-car-6f5de8", "Arduino Project Hub", "https://projecthub.arduino.cc/ada/robot-car-6f5de8"),
    ("https://hackaday.io/project/21904-hexapod", "Hackaday.io", "https://hackaday.io/project/21904-hexapod"),
    ("https://www.thingiverse.com/thing:1015238", "Thingiverse", "https://www.thingiverse.com/thing:1015238"),
    ("https://www.tinkercad.com/things/iSu5XFFHd0I-arm", "Tinkercad", "https://www.tinkercad.com/things/iSu5XFFHd0I-arm"),
    ("https://wokwi.com/projects/305566932847821378", "Wokwi", "https://wokwi.com/projects/305566932847821378"),
    ("https://huggingface.co/spaces/ada/demo", "Hugging Face", "https://huggingface.co/spaces/ada/demo"),
    ("https://gitlab.com/club/team/robot", "GitLab", "https://gitlab.com/club/team/robot"),
    ("https://codeberg.org/ada/robot", "Codeberg", "https://codeberg.org/ada/robot"),
    ("https://vimeo.com/76979871", "Vimeo", "https://vimeo.com/76979871"),
    ("https://www.printables.com/model/3161-3d-benchy", "Printables", "https://www.printables.com/model/3161-3d-benchy"),
    ("https://makerworld.com/en/models/15264", "MakerWorld", "https://makerworld.com/en/models/15264"),
    ("https://grabcad.com/library/robot-arm-1", "GrabCAD", "https://grabcad.com/library/robot-arm-1"),
    ("https://devpost.com/software/robot", "Devpost", "https://devpost.com/software/robot"),
    ("https://www.linkedin.com/posts/ada_robot-activity-71-AbC?utm_source=share", "LinkedIn", "https://www.linkedin.com/posts/ada_robot-activity-71-AbC"),
    ("https://www.instagram.com/reel/Cxyz123_/", "Instagram", "https://www.instagram.com/reel/Cxyz123_"),
]


@pytest.mark.parametrize("link, site, address", LINKS)
def test_project_links(link, site, address):
    found = showcase.place(link)
    assert (found[0].name, found[1]) == (site, address)
    assert showcase.place(address) == found, "the plain address stays as it is"


def test_every_site_has_been_tried():
    assert set(showcase.NAMES) == {site for _, site, _ in LINKS}


@pytest.mark.parametrize("link", [
    "https://github.com@evil.org/a/b", "https://github.com:8080/a/b", "https://github.com.evil.org/a/b", "https://evil.org/github.com/a/b",
    "http://127.0.0.1:8000/a/b", "http://localhost/a/b", "file:///etc/passwd", "ftp://github.com/a/b", "javascript:alert(1)", "https://[bad/a",
    "https://github.com/the-robotronics-club", "https://github.com/a/b?x=1/../../c/d/e/f/g", "https://www.instructables.com/circuits/robots/projects/", "",
])
def test_other_links_are_never_opened(link, client_for, monkeypatch):
    def refuse(*args, **kwargs):
        raise AssertionError("contacted a site")

    if link.startswith("https://github.com/a/b?"):
        assert showcase.place(link)[1] == "https://github.com/a/b", "the query is dropped"
        return
    monkeypatch.setattr(showcase._opener, "open", refuse)
    monkeypatch.setattr(showcase.links.urllib.request, "urlopen", refuse)
    assert showcase.place(link) is None
    assert client_for().post("/api/builds", json={"url": link}).status_code == 422


def test_a_redirect_cannot_lead_elsewhere():
    ask = showcase.urllib.request.Request("https://github.com/ada/robot-arm")
    follow = showcase._SameSite().redirect_request
    assert follow(ask, None, 301, "", {}, "https://github.com/ada/new-name").full_url == "https://github.com/ada/new-name"
    for bad in ("http://127.0.0.1:8000/a/b", "https://evil.org/a/b", "https://gitlab.com/a/b", "file:///etc/passwd"):
        with pytest.raises(urllib.error.HTTPError):
            follow(ask, None, 302, "", {}, bad)


def test_only_the_sites_own_pictures_are_shown():
    site = showcase.place("https://github.com/ada/robot-arm")[0]
    read = lambda picture: showcase.read(site, "https://github.com/ada/robot-arm", GITHUB.replace("https://opengraph.githubassets.com/1/ada/robot-arm", picture))["image"]  # noqa: E731
    assert read("https://opengraph.githubassets.com/1/a/b") == "https://opengraph.githubassets.com/1/a/b"
    for bad in ("https://evil.org/x.png", "http://opengraph.githubassets.com/x", "javascript:alert(1)", "https://opengraph.githubassets.com.evil.org/x", "data:image/png;base64,AA"):
        assert read(bad) == ""


def test_the_gallery(client_for, anon, web):
    ann, bob, teacher = client_for(), client_for(), client_for("instructor")
    url = "https://github.com/ada/robot-arm"
    web[url] = GITHUB
    entry = {"url": url + "/", "project": KEY, "note": "It waves."}
    assert anon.post("/api/builds", json=entry).status_code == 401
    assert ann.post("/api/builds", json=entry | {"project": "project:drones/no-such-thing"}).status_code == 404
    saved = ann.post("/api/builds", json=entry).json()
    assert (saved["title"], saved["author"], saved["site"], saved["by"]) == ("robot-arm", "ada", "GitHub", ann.username)
    assert saved["image"] == "https://opengraph.githubassets.com/1/ada/robot-arm" and saved["mine"]
    assert bob.post("/api/builds", json={"url": url}).status_code == 409
    shown = anon.get("/api/builds").json()["builds"][0]
    assert shown == saved | {"mine": False}

    page = f"/api/builds/{saved['id']}"
    assert anon.delete(page).status_code == 401 and bob.delete(page).status_code == 404
    assert teacher.delete(page).status_code == 204
    assert saved["id"] not in [b["id"] for b in anon.get("/api/builds").json()["builds"]]


def test_a_title_is_asked_for_when_the_page_cannot_be_read(client_for, web):
    ann = client_for()
    missing = ann.post("/api/builds", json={"url": "https://github.com/ada/gone"})
    assert missing.status_code == 404
    assert ann.post("/api/builds", json={"url": "https://github.com/ada/gone", "title": "Mine"}).status_code == 404
    web["https://github.com/ada/not-a-project"] = GITHUB.replace("object", "profile")
    assert ann.post("/api/builds", json={"url": "https://github.com/ada/not-a-project"}).status_code == 404

    web["https://github.com/ada/busy"] = urllib.error.HTTPError("", 503, "", {}, None)
    web["https://github.com/ada/silent"] = TimeoutError()
    for url in ("https://github.com/ada/busy", "https://github.com/ada/silent", "https://grabcad.com/library/gripper-9"):
        refused = ann.post("/api/builds", json={"url": url})
        assert refused.status_code == 422 and "Type one" in refused.json()["detail"]
        saved = ann.post("/api/builds", json={"url": url, "title": "My gripper"}).json()
        assert saved["title"] == "My gripper" and saved["image"] == ""


# ---------------------------------------------------------------- questions


def ask(client, body="Why does it drift?", project=KEY):
    return client.post("/api/questions", json={"project": project, "body": body})


def threads(client, project=KEY):
    return client.get("/api/questions", params={"path": "drones"}).json().get(project, [])


def test_questions_and_answers(client_for, anon):
    ann, bob, teacher = client_for(), client_for(), client_for("instructor")
    assert ask(anon).status_code == 401
    assert ask(ann, project="project:drones/no-such-thing").status_code == 404
    assert ask(ann, body="  ").status_code == 422
    ident = ask(ann, "My drone <b>drifts</b>.\n    kp = 3").json()["id"]
    assert threads(anon, OTHER) == [], "it belongs to one project"
    waiting = lambda: [q["id"] for q in teacher.get("/api/manage/questions").json()]  # noqa: E731
    assert ident in waiting() and ann.get("/api/manage/questions").status_code == 403
    ann.post(f"/api/questions/{ident}/answers", json={"body": "Still drifting."})
    assert ident in waiting(), "answering yourself is not an answer"

    reply = teacher.post(f"/api/questions/{ident}/answers", json={"body": "Lower ki."}).json()
    assert reply["staff"] and ident not in waiting()
    thread = next(t for t in threads(anon) if t["id"] == ident)
    assert thread["body"] == "My drone <b>drifts</b>.\n    kp = 3" and [a["body"] for a in thread["answers"]] == ["Still drifting.", "Lower ki."]
    assert not thread["mine"] and next(t for t in threads(ann) if t["id"] == ident)["mine"]
    assert next(q for q in ann.get("/api/questions/mine").json() if q["id"] == ident)["answers"] == 1
    assert bob.post(f"/api/questions/{reply['id']}/answers", json={"body": "Yes."}).status_code == 404, "answers have no answers"
    assert anon.get("/api/questions", params={"path": "nowhere"}).status_code == 404


def test_removing_questions(client_for, anon):
    ann, bob, teacher = client_for(), client_for(), client_for("instructor")
    alone, shared = ask(ann).json()["id"], ask(ann).json()["id"]
    bob.post(f"/api/questions/{shared}/answers", json={"body": "Check the gyro."})
    assert bob.delete(f"/api/questions/{alone}").status_code == 404 and anon.delete(f"/api/questions/{alone}").status_code == 401
    assert ann.delete(f"/api/questions/{alone}").status_code == 204
    assert ann.delete(f"/api/questions/{shared}").status_code == 204
    left = {t["id"]: t for t in threads(anon)}
    assert alone not in left
    assert left[shared]["body"] == "" and left[shared]["by"] is None and left[shared]["answers"][0]["body"] == "Check the gyro."
    assert teacher.delete(f"/api/questions/{shared}").status_code == 204
    assert shared not in {t["id"] for t in threads(anon)}


def test_suspended_people_disappear(client_for, anon, web):
    admin, ann = client_for("admin"), client_for()
    web["https://github.com/ada/spam"] = GITHUB
    ident, build = ask(ann).json()["id"], ann.post("/api/builds", json={"url": "https://github.com/ada/spam"}).json()["id"]
    admin.patch(f"/api/manage/people/{ann.username}", json={"is_active": False})
    assert ident not in {t["id"] for t in threads(anon)}
    assert build not in [b["id"] for b in anon.get("/api/builds").json()["builds"]]


def test_posting_is_slowed_down(client_for):
    ann = client_for()
    codes = [ask(ann).status_code for _ in range(21)]
    assert codes == [201] * 20 + [429]
