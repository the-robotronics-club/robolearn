from robolearn import catalog, links
from robolearn.config import settings
from robolearn.schemas import Video

TUTORIAL = {
    "title": "First flight", "url": "https://example.org/first-flight", "source": "Example", "kind": "guide",
    "note": "Take off and land.",
}


def path_doc(slug="underwater", **changes):
    stages = [{"title": "Start", "tutorials": [TUTORIAL]}]
    return {"slug": slug, "title": "Underwater robots", "summary": "Below the surface.", "stages": stages} | changes


def some_urls(slug, n):
    return [t.url for s in catalog.get(slug).stages for t in s.tutorials][:n]


def test_accounts(anon):
    form = {"username": "Ada_L", "password": "correct horse"}
    assert anon.get("/api/auth/me").json() is None
    assert anon.post("/api/auth/register", json=form).status_code == 201
    assert anon.get("/api/auth/me").json() == {"username": "Ada_L", "display_name": "Ada_L", "role": "student"}
    assert anon.post("/api/auth/register", json=form | {"username": "ada_l"}).status_code == 409
    anon.post("/api/auth/logout")
    assert anon.get("/api/auth/me").json() is None
    assert anon.post("/api/auth/login", json=form | {"password": "wrong"}).status_code == 401
    assert anon.post("/api/auth/login", json=form | {"username": "ADA_L"}).status_code == 200


def test_roles_are_not_self_service(anon):
    form = {"username": "sneaky", "password": "correct horse", "role": "admin"}
    assert anon.post("/api/auth/register", json=form).status_code == 422


def test_anyone_can_browse(anon):
    library = anon.get("/api/library").json()
    assert library["paths"][0]["title"] == "Drones"
    assert library["paths"][0]["stages"][0]["tutorials"][0]["kind"] == "video"


def test_progress(client_for, anon):
    assert anon.get("/api/progress").status_code == 401
    a, b = client_for(), client_for()
    one, two = some_urls("drones", 2)
    assert a.get("/api/progress").json() == []
    assert set(a.put("/api/progress", json={"done": [one, two, "https://example.org/unknown"]}).json()) == {one, two}
    assert set(a.put("/api/progress", json={"done": [one]}).json()) == {one, two}, "ticking twice is harmless"
    assert a.put("/api/progress", json={"undone": [one]}).json() == [two]
    assert b.get("/api/progress").json() == []


def test_shared_tutorials_count_in_every_path(client_for):
    shared = catalog.urls(catalog.get("robot-arms")) & catalog.urls(catalog.get("industrial"))
    assert shared
    student, teacher = client_for(), client_for("instructor")
    student.put("/api/progress", json={"done": list(shared)})
    row = next(r for r in teacher.get("/api/manage/people").json() if r["username"] == student.username)
    count = {"tutorials": len(shared), "projects": 0}
    assert row["finished"] == {"robot-arms": count, "industrial": count} and row["last_active"]


def test_videos_and_projects_can_be_ticked(client_for, anon):
    library = anon.get("/api/library").json()
    listed, videos = next(iter(library["playlists"].items()))
    video = f"https://www.youtube.com/watch?v={videos[0]['id']}"
    project = next(iter(catalog.project_keys(catalog.get("drones"))))
    student, teacher = client_for(), client_for("instructor")
    ticks = student.put("/api/progress", json={"done": [video, project, "project:drones/no-such-thing"]}).json()
    assert set(ticks) == {video, project}
    row = next(r for r in teacher.get("/api/manage/people").json() if r["username"] == student.username)
    assert row["finished"]["drones"]["projects"] == 1
    assert student.put("/api/progress", json={"done": [video], "undone": [video, project]}).json() == [video]


def test_manage_is_closed_to_students(client_for, anon):
    student = client_for()
    for client, code in ((anon, 401), (student, 403)):
        assert client.get("/api/manage/people").status_code == code
        assert client.post("/api/manage/paths", json=path_doc()).status_code == code
        assert client.put("/api/manage/paths/drones", json=path_doc("drones")).status_code == code
        assert client.delete("/api/manage/paths/drones").status_code == code
        assert client.get("/api/manage/lookup", params={"url": "https://youtu.be/C0KBu2ihp-s"}).status_code == code
    assert catalog.get("drones").title == "Drones"


def test_an_instructor_adds_a_specialisation(client_for, anon):
    teacher = client_for("instructor")
    assert teacher.post("/api/manage/paths", json=path_doc()).status_code == 201
    assert teacher.post("/api/manage/paths", json=path_doc()).status_code == 409
    assert "underwater" in [p["slug"] for p in anon.get("/api/library").json()["paths"]]
    assert (settings.content_dir / "paths" / "underwater.yaml").exists()

    assert teacher.put("/api/manage/paths/underwater", json=path_doc(title="Marine robots")).status_code == 200
    assert catalog.get("underwater").title == "Marine robots"
    assert teacher.put("/api/manage/paths/underwater", json=path_doc("marine")).status_code == 422
    assert teacher.delete("/api/manage/paths/underwater").status_code == 204
    assert catalog.get("underwater") is None
    assert teacher.put("/api/manage/paths/underwater", json=path_doc()).status_code == 404


def test_an_instructor_adds_a_playlist_and_a_project(client_for, anon, monkeypatch):
    asked = []

    def playlist(listed, check=True):
        asked.append(listed)
        return [Video(id="aaaaaaaaaaa", title="One", seconds=90), Video(id="bbbbbbbbbbb", title="Two", seconds=3600)]

    monkeypatch.setattr(links, "playlist", playlist)
    listed = "PLtest-playlist-1"
    url = f"https://www.youtube.com/playlist?list={listed}"
    lessons = TUTORIAL | {"kind": "playlist", "url": url}
    project = {"slug": "dive", "title": "Dive", "brief": "Go down.", "goals": ["It comes back up"], "helps": [url]}
    doc = path_doc("diving", stages=[{"title": "Start", "tutorials": [lessons], "project": project}])
    teacher = client_for("instructor")
    try:
        saved = teacher.post("/api/manage/paths", json=doc).json()
        assert saved["stages"][0]["tutorials"][0]["length"] == "2 videos, 1 h 2 min"
        assert [v["title"] for v in anon.get("/api/library").json()["playlists"][listed]] == ["One", "Two"]
        assert teacher.put("/api/manage/paths/diving", json=saved).status_code == 200
        assert asked == [listed], "YouTube is asked once"
        twice = path_doc("diving", stages=[{"title": t, "project": project} for t in ("One", "Two")])
        assert teacher.put("/api/manage/paths/diving", json=twice).status_code == 422
    finally:
        teacher.delete("/api/manage/paths/diving")
        (settings.content_dir / "playlists" / f"{listed}.json").unlink(missing_ok=True)


def test_a_path_is_saved_even_when_youtube_does_not_answer(client_for, monkeypatch):
    def fail(*args, **kwargs):
        raise OSError("no network")

    monkeypatch.setattr(links, "playlist", fail)
    lessons = TUTORIAL | {"kind": "playlist", "url": "https://www.youtube.com/playlist?list=PLtest-playlist-2"}
    doc = path_doc("offline", stages=[{"title": "Start", "tutorials": [lessons]}])
    teacher = client_for("instructor")
    assert teacher.post("/api/manage/paths", json=doc).status_code == 201
    assert teacher.delete("/api/manage/paths/offline").status_code == 204


def test_unsafe_paths_are_refused(client_for):
    teacher = client_for("instructor")
    for doc in (
        path_doc("../escape"), path_doc("Under Water"), path_doc(title=" "),
        path_doc(stages=[{"title": "S", "tutorials": [TUTORIAL | {"url": "javascript:alert(1)"}]}]),
        path_doc(stages=[{"title": "S", "tutorials": [TUTORIAL | {"cover": '"><script>'}]}]),
    ):
        assert teacher.post("/api/manage/paths", json=doc).status_code == 422


def test_lookup_only_asks_youtube(client_for, monkeypatch):
    def refuse(*args, **kwargs):
        raise AssertionError("contacted a site that is not YouTube")

    monkeypatch.setattr(links.urllib.request, "urlopen", refuse)
    teacher = client_for("instructor")
    for url in ("http://127.0.0.1:8000/api", "https://example.org/watch?v=C0KBu2ihp-s", "file:///etc/passwd"):
        assert teacher.get("/api/manage/lookup", params={"url": url}).status_code == 422


def test_admins_change_roles_and_access(client_for):
    admin, teacher, student = client_for("admin"), client_for("instructor"), client_for()
    page = f"/api/manage/people/{student.username}"
    assert teacher.patch(page, json={"role": "admin"}).status_code == 403
    assert admin.patch(page, json={"role": "instructor"}).status_code == 204
    assert student.get("/api/manage/people").status_code == 200
    assert admin.patch(page, json={"is_active": False}).status_code == 204
    assert student.get("/api/auth/me").json() is None
    assert student.post("/api/auth/login", json={"username": student.username, "password": "correct horse"}).status_code == 401
    assert admin.patch(f"/api/manage/people/{admin.username}", json={"role": "student"}).status_code == 422
    assert admin.patch("/api/manage/people/nobody", json={"role": "student"}).status_code == 404


def test_unknown_addresses(anon):
    assert anon.get("/api/problems").status_code == 404
    page = anon.get("/../../backend/pyproject.toml")
    assert "setuptools" not in page.text
