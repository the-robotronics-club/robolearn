import os
import time

import pytest

from robolearn import catalog, chores, links, pages, pictures
from robolearn.api import lessons
from robolearn.config import settings
from robolearn.db import SessionLocal, utcnow
from robolearn.models import Picture

JPEG = b"\xff\xd8\xff\xe0\x00\x04ab\xff\xc0\x00\x11\x08" + (600).to_bytes(2, "big") + (800).to_bytes(2, "big") + b"\x03" + b"." * 40 + b"\xff\xd9"


@pytest.fixture(autouse=True)
def same_paths():
    """Publishing changes the file of a path, so it is put back."""
    files = {f: f.read_bytes() for f in (settings.content_dir / "paths").glob("*.yaml")}
    yield
    for file, text in files.items():
        if file.read_bytes() != text:
            file.write_bytes(text)


def picture(client) -> str:
    answer = client.post("/api/pictures", content=JPEG, headers={"Content-Type": "image/jpeg"})
    assert answer.status_code == 201, answer.text
    return answer.json()["name"]


def text(*parts, **changes) -> dict:
    parts = parts or ({"type": "text", "text": "Plug it in."},)
    return {
        "title": "Blink without crying", "note": "Make one LED blink.", "path": "drones", "stage": 1, "level": "beginner", "length": "20 min",
        "tools": ["Arduino"], "steps": [{"title": "Wire it", "parts": list(parts)}],
    } | changes


def write(client, draft: dict | None = None) -> str:
    code = client.post("/api/lessons", json={}).json()["code"]
    saved = client.put(f"/api/lessons/{code}", json={"version": 1, "draft": draft or text()})
    assert saved.status_code == 200, saved.text
    return code


def version(client, code: str) -> int:
    return client.get(f"/api/lessons/{code}/draft").json()["version"]


def send(client, code: str):
    return client.post(f"/api/lessons/{code}/send", json={"version": version(client, code)})


def publish(staff, code: str, **where):
    return staff.post(f"/api/manage/lessons/{code}/publish", json={"version": version(staff, code)} | where)


def listed(client) -> dict:
    """{address: (path, stage, tutorial)} of the members' tutorials that the site shows."""
    return {
        t["url"]: (p["slug"], i, t) for p in client.get("/api/library").json()["paths"]
        for i, s in enumerate(p["stages"]) for t in s["tutorials"] if t["url"].startswith("/")
    }


def test_from_draft_to_the_site(client_for, anon):
    ann, tara = client_for(), client_for("instructor")
    name = picture(ann)
    code = write(ann, text({"type": "text", "text": "Red to red."}, {"type": "picture", "file": name, "caption": "Like this"}, {"type": "code", "text": "  x = 1\n", "file": "a.py"}))
    url = f"/tutorials/{code}"
    assert anon.get(f"/api/lessons/{code}").status_code == 404, "a draft is nobody else's business"
    assert tara.get(f"/api/lessons/{code}/draft").status_code == 404
    assert send(ann, code).json() == {"state": "waiting"}
    assert [x["code"] for x in tara.get("/api/manage/lessons").json()] == [code]
    assert url not in listed(anon)
    assert publish(tara, code, path="drones", stage=2).json() == {"state": "live"}

    slug, stage, entry = listed(anon)[url]
    assert (slug, stage) == ("drones", 2), "the instructor has the last word"
    assert entry["title"] == "Blink without crying" and entry["source"] == ann.username and entry["cover"] == f"picture:{name}"
    seen = anon.get(f"/api/lessons/{code}").json()
    assert seen["text"]["steps"][0]["parts"][2]["text"] == "  x = 1\n", "code keeps its spaces"
    assert seen["by"] == ann.username and not seen["mine"]
    assert tara.get("/api/manage/lessons").json() == []

    # From here on it is a tutorial like any other.
    bob = client_for()
    assert url in bob.put("/api/progress", json={"done": [url]}).json()
    assert bob.put("/api/helped", json={"url": url, "on": True}).json()["counts"][url] == 1
    asked = bob.post("/api/questions", json={"project": url, "body": "Which red?"})
    assert asked.status_code == 201
    assert [q["body"] for q in anon.get("/api/questions?path=drones").json()[url]] == ["Which red?"]
    assert ann.get("/api/lessons").json()[0]["questions"] == 1
    assert url in {q["project"] for q in tara.get("/api/manage/questions").json()}
    assert anon.post("/api/suggestions", json={"kind": "problem", "url": url}).status_code == 201
    assert anon.post("/api/suggestions", json={"kind": "tutorial", "url": url}).status_code == 422


def test_readers_keep_the_approved_version(client_for, anon):
    ann, tara = client_for(), client_for("instructor")
    code = write(ann)
    send(ann, code), publish(tara, code, path="drones", stage=0)
    now = version(ann, code)
    assert ann.put(f"/api/lessons/{code}", json={"version": now, "draft": text(title="Blink, but better")}).status_code == 200
    assert anon.get(f"/api/lessons/{code}").json()["text"]["title"] == "Blink without crying"
    send(ann, code)
    assert tara.post(f"/api/manage/lessons/{code}/return", json={"version": version(tara, code), "remark": "Say which LED."}).status_code == 200
    mine = ann.get("/api/lessons").json()[0]
    assert (mine["state"], mine["live"], mine["remark"]) == ("back", True, "Say which LED.")
    send(ann, code)
    assert publish(tara, code).status_code == 200, "it has a place already"
    slug, stage, entry = listed(anon)[f"/tutorials/{code}"]
    assert (slug, stage, entry["title"]) == ("drones", 0, "Blink, but better")
    assert len([t for t in catalog.get("drones").stages[0].tutorials if t.url == f"/tutorials/{code}"]) == 1


def test_what_is_missing(client_for):
    ann = client_for()
    code = write(ann, text(title="", steps=[{"title": "", "parts": [{"type": "text", "text": "Go"}]}, {"title": "Empty", "parts": [{"type": "text", "text": " "}, {"type": "video", "id": ""}]}]))
    answer = send(ann, code)
    assert answer.status_code == 422
    assert answer.json()["detail"] == "Nearly there. It still needs a title, a title for step 1 and something in step 2."
    fresh = ann.post("/api/lessons", json={"path": "drones"}).json()["code"]
    assert "at least one step" in send(ann, fresh).json()["detail"]
    assert ann.get(f"/api/lessons/{fresh}/draft").json()["text"]["path"] == "drones"


def test_empty_boxes_are_left_out(client_for):
    ann = client_for()
    code = write(ann, text({"type": "text", "text": "Go"}, {"type": "code", "text": "\n"}, {"type": "video", "id": ""}))
    assert send(ann, code).status_code == 200
    assert [p["type"] for p in ann.get(f"/api/lessons/{code}/draft").json()["text"]["steps"][0]["parts"]] == ["text"]


def test_two_windows_do_not_overwrite_each_other(client_for):
    ann = client_for()
    code = write(ann)
    assert ann.put(f"/api/lessons/{code}", json={"version": 2, "draft": text(title="One")}).json() == {"version": 3}
    late = ann.put(f"/api/lessons/{code}", json={"version": 2, "draft": text(title="Two")})
    assert late.status_code == 409 and "Reload" in late.json()["detail"]
    assert ann.get("/api/lessons").json()[0]["title"] == "One"


def test_an_instructor_publishes_what_they_read(client_for, anon):
    ann, tara = client_for(), client_for("instructor")
    code = write(ann)
    send(ann, code)
    read = version(tara, code)
    assert ann.put(f"/api/lessons/{code}", json={"version": read, "draft": text(title="Sneaky")}).status_code == 409, "not while it is being read"
    assert ann.post(f"/api/lessons/{code}/recall", json={"version": read}).status_code == 200
    assert tara.post(f"/api/manage/lessons/{code}/publish", json={"version": read, "path": "drones"}).status_code == 409
    ann.put(f"/api/lessons/{code}", json={"version": read + 1, "draft": text(title="Sneaky")}), send(ann, code)
    assert tara.post(f"/api/manage/lessons/{code}/publish", json={"version": read, "path": "drones"}).status_code == 409
    assert listed(anon) == {}
    assert publish(tara, code, path="nowhere").status_code == 422
    assert publish(tara, code, path="drones", stage=99).status_code == 422
    assert anon.get(f"/api/lessons/{code}").status_code == 404, "a refusal publishes nothing"


def test_only_the_right_people(client_for, anon):
    ann, bob, tara = client_for(), client_for(), client_for("instructor")
    code = write(ann)
    change = {"version": 2, "draft": text(title="Mine now")}
    assert anon.post("/api/lessons", json={}).status_code == 401 and anon.get("/api/lessons").status_code == 401
    assert anon.post("/api/pictures", content=JPEG, headers={"Content-Type": "image/jpeg"}).status_code == 401
    for other in (bob, tara):
        assert other.put(f"/api/lessons/{code}", json=change).status_code == 404
        assert other.delete(f"/api/lessons/{code}").status_code == 404
        assert other.post(f"/api/lessons/{code}/send", json={"version": 2}).status_code == 404
    send(ann, code)
    assert bob.get(f"/api/lessons/{code}/draft").status_code == 404
    for path in ("publish", "return", "take-down"):
        assert ann.post(f"/api/manage/lessons/{code}/{path}", json={"version": 3, "remark": "I like it"}).status_code == 403
    assert ann.get("/api/manage/lessons").status_code == 403
    assert bob.put(f"/api/lessons/{write(bob)}", json={"version": 2, "draft": text({"type": "picture", "file": picture(ann)})}).status_code == 422, "somebody else's picture"


def test_instructors_publish_their_own_at_once(client_for, anon):
    tara = client_for("instructor")
    code = write(tara, text(path=""))
    assert send(tara, code).json()["detail"] == "Nearly there. It still needs a path to put it in.", "nobody else will choose the place"
    tara.put(f"/api/lessons/{code}", json={"version": version(tara, code), "draft": text(stage=1)})
    assert send(tara, code).json() == {"state": "live"}
    assert listed(anon)[f"/tutorials/{code}"][:2] == ("drones", 1)


def test_taking_down_and_deleting(client_for, anon):
    ann, tara = client_for(), client_for("instructor")
    code = write(ann)
    send(ann, code), publish(tara, code, path="drones", stage=0)
    shown = tara.get(f"/api/lessons/{code}").json()["version"]
    assert tara.post(f"/api/manage/lessons/{code}/take-down", json={"version": shown, "remark": "It smokes."}).status_code == 200
    assert listed(anon) == {} and anon.get(f"/api/lessons/{code}").status_code == 404
    assert not catalog.written(catalog.get("drones"))
    mine = ann.get("/api/lessons").json()[0]
    assert (mine["state"], mine["live"], mine["remark"]) == ("back", False, "It smokes.")
    send(ann, code), publish(tara, code, path="drones", stage=0)
    assert ann.delete(f"/api/lessons/{code}").status_code == 204
    assert ann.get("/api/lessons").json() == [] and not catalog.written(catalog.get("drones"))


def test_a_suspended_author_waits_for_nothing(client_for):
    ann, admin = client_for(), client_for("admin")
    code = write(ann)
    send(ann, code)
    assert code in [x["code"] for x in admin.get("/api/manage/lessons").json()]
    admin.patch(f"/api/manage/people/{ann.username}", json={"is_active": False})
    assert code not in [x["code"] for x in admin.get("/api/manage/lessons").json()]


def test_an_entry_without_a_text_is_not_shown(client_for, anon):
    """Such as after moving to a new server with the paths but without the database."""
    tara = client_for("instructor")
    code = write(tara)
    send(tara, code)
    path = catalog.get("drones").model_copy(deep=True)
    path.stages[0].tutorials.append(path.stages[1].tutorials[-1].model_copy(update={"url": "/tutorials/aaaaaaaaaa"}))
    catalog.save(path)
    assert list(listed(anon)) == [f"/tutorials/{code}"]


def test_the_link_check_leaves_them_alone(client_for, monkeypatch):
    tara = client_for("instructor")
    send(tara, write(tara))
    monkeypatch.setattr(links, "check", lambda url: ("ok", ""))
    assert not [url for *_, url in links.check_all() if not url.startswith("http")]


def test_pictures(client_for, anon):
    ann = client_for()
    name = picture(ann)
    assert name.endswith("-800x600.jpg")
    answer = anon.get(f"/api/pictures/{name}")
    assert answer.content == JPEG and answer.headers["content-type"] == "image/jpeg" and "immutable" in answer.headers["cache-control"]
    for bad in (b"<svg onload=alert(1)>", b"\x89PNG....", JPEG[:12], b"\xff\xd8\xff", JPEG.replace((600).to_bytes(2, "big"), b"\xff\xff"), b""):
        assert ann.post("/api/pictures", content=bad, headers={"Content-Type": "image/jpeg"}).status_code == 422
    for name in ("..%2frobolearn.db", "robolearn.db", "aaaaaaaaaaaaaaaa-1x1.jpg"):
        assert anon.get(f"/api/pictures/{name}").status_code == 404
    assert ann.post("/api/pictures", content=b"\xff\xd8\xff" + b"." * 1_000_000, headers={"Content-Type": "image/jpeg"}).status_code == 413


def test_there_is_an_end_to_it(client_for, monkeypatch):
    ann = client_for()
    monkeypatch.setattr(lessons, "MOST", 1), monkeypatch.setattr(lessons, "MOST_PICTURES", 1)
    assert [ann.post("/api/lessons", json={}).status_code for _ in range(2)] == [201, 409]
    picture(ann)
    assert ann.post("/api/pictures", content=JPEG).status_code == 409
    monkeypatch.setattr(lessons, "MOST_PICTURES", 9), monkeypatch.setattr(lessons, "ALL_PICTURES", 100)
    assert ann.post("/api/pictures", content=JPEG).status_code == 503
    long = [{"title": "Long", "parts": [{"type": "code", "text": "x" * 12000}] * 17}]
    code = ann.get("/api/lessons").json()[0]["code"]
    assert "whole book" in ann.put(f"/api/lessons/{code}", json={"version": 1, "draft": text(steps=long)}).text


def test_unused_pictures_go_after_a_day(client_for):
    ann = client_for()
    used, unused, new = (picture(ann) for _ in range(3))
    write(ann, text({"type": "picture", "file": used}))
    before = time.time() - 2 * pictures.DAY
    with SessionLocal() as db:
        for name in (used, unused):
            db.get(Picture, name).created_at = utcnow().fromtimestamp(before, utcnow().tzinfo)
            os.utime(pictures.find(name), (before, before))
        db.commit()
    chores.back_up()
    copies = settings.backup_dir / "pictures"
    assert {f.name for f in copies.iterdir()} >= {used, unused, new}
    assert pictures.tidy() >= 1
    assert pictures.find(used) and pictures.find(new) and not pictures.find(unused)
    pictures.back_up(copies, 14)
    assert (copies / unused).exists(), "kept for as long as the database copies that need it"
    os.utime(copies / unused, (0, 0))
    pictures.back_up(copies, 14)
    assert not (copies / unused).exists() and (copies / used).read_bytes() == JPEG


def test_shared_links(client_for):
    tara = client_for("instructor")
    name = picture(tara)
    code = write(tara, text({"type": "picture", "file": name}, title="Blink & <b>cry</b>"))
    index = "<html><head><title>RoboLearn</title>\n<meta name=\"description\" content=\"Usual.\" />\n</head></html>"
    assert "Blink" not in pages.with_preview(index, f"tutorials/{code}", "https://x.org")
    send(tara, code)
    page = pages.with_preview(index, f"tutorials/{code}", "https://x.org")
    assert "<title>Blink &amp; &lt;b&gt;cry&lt;/b&gt; · RoboLearn</title>" in page and f"https://x.org/api/pictures/{name}" in page
    assert '"og:image:width" content="800"' in page and "Make one LED blink." in page
