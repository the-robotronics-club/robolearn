"""Checks on the tutorials themselves. Whether links still work is 'robolearn check-links', which needs the internet."""

import json

import pytest
import yaml

from robolearn import catalog, links
from robolearn.config import settings
from robolearn.schemas import Video

ALL = [(p.slug, s.title, t) for p in catalog.paths() for s in p.stages for t in s.tutorials]
SHELVES = [p for p in catalog.paths() if p.shelf]
PATHS = [p for p in catalog.paths() if not p.shelf]


def test_the_library_is_worth_visiting():
    assert catalog.paths()[0].slug == "drones"
    assert len(PATHS) >= 9
    assert len({t.url for *_, t in ALL}) >= 350
    assert min(len(catalog.urls(p)) for p in catalog.paths()) >= 18
    drones = {t.source for slug, _, t in ALL if slug == "drones"}
    assert {"JdeRobot", "The Construct", "Webots", "PX4", "ArduPilot"} <= drones


@pytest.mark.parametrize("path", catalog.paths(), ids=lambda p: p.slug)
def test_path_reads_well(path):
    assert path.summary and path.stages
    titles = [s.title for s in path.stages]
    assert len(set(titles)) == len(titles)
    listed = [t.url for s in path.stages for t in s.tutorials]
    assert len(set(listed)) == len(listed), "the same tutorial appears twice"
    for stage in path.stages:
        assert stage.tutorials, f"{stage.title} is empty"
        for t in stage.tutorials:
            assert t.note.endswith((".", "?")), t.title


def test_a_tutorial_reads_the_same_everywhere():
    seen = {}
    for *_, t in ALL:
        assert seen.setdefault(t.url, t) == t, t.title


def test_the_shelf_has_books_and_courses():
    kinds = [t.kind for p in SHELVES for s in p.stages for t in s.tutorials]
    assert kinds.count("book") >= 25 and len(kinds) - kinds.count("book") >= 25
    assert set(kinds) <= {"book", "course", "playlist"}
    assert catalog.paths()[-1] in SHELVES, "the paths come first"


@pytest.mark.parametrize("path", PATHS, ids=lambda p: p.slug)
def test_every_stage_ends_with_a_project(path):
    known = {t.url for *_, t in ALL}
    for stage in path.stages:
        project = stage.project
        assert project, stage.title
        assert len(project.goals) >= 2 and project.brief.endswith((".", "?"))
        assert project.helps and set(project.helps) <= known, project.title
        assert not any(goal.endswith(".") for goal in project.goals), project.title


def test_every_playlist_has_its_videos():
    listed = {catalog.playlist_id(t.url): t for *_, t in ALL if t.kind == "playlist"}
    assert set(listed) == set(catalog.playlists()), "run make playlists"
    for key, videos in catalog.playlists().items():
        assert videos and len({v.id for v in videos}) == len(videos)
        assert listed[key].length == links.length(videos)
        file = settings.content_dir / "playlists" / f"{key}.json"
        before = file.read_text()
        catalog.save_playlist(key, videos)
        assert file.read_text() == before


NEW_PAGE = {"contents": [
    {"lockupViewModel": {
        "contentId": "aaaaaaaaaaa",
        "metadata": {"lockupMetadataViewModel": {"title": {"content": "One"}}},
        "contentImage": [{"thumbnailBadgeViewModel": {"text": "1:02:03"}}, {"thumbnailBadgeViewModel": {"text": "Now playing"}}],
    }},
    {"lockupViewModel": {"contentId": "bbbbbbbbbbb", "metadata": {"lockupMetadataViewModel": {"title": {"content": "[Private video]"}}}}},
]}
OLD_PAGE = {"contents": [
    {"playlistVideoRenderer": {"videoId": "aaaaaaaaaaa", "title": {"runs": [{"text": "O"}, {"text": "ne"}]}, "lengthSeconds": "3723"}},
    {"playlistVideoRenderer": {"videoId": "bbbbbbbbbbb", "title": {"runs": [{"text": "[Deleted video]"}]}}},
]}


@pytest.mark.parametrize("data", [NEW_PAGE, OLD_PAGE], ids=["new page", "old page"])
def test_reading_a_playlist_page(data):
    page = f"<script>var ytInitialData = {json.dumps(data)};if (window.x) {{}}</script>"
    assert links._parse_playlist(page) == [Video(id="aaaaaaaaaaa", title="One", seconds=3723)]
    assert links._parse_playlist("<html>Before you continue to YouTube</html>") == []


@pytest.mark.parametrize("t", [t for *_, t in ALL if t.kind in ("video", "playlist")], ids=lambda t: t.title)
def test_videos_can_be_played(t):
    found = links.youtube(t.url)
    assert found and found["kind"] == t.kind and found["url"] == t.url
    assert t.cover and t.length


def test_a_tutorial_is_described_the_same_way_everywhere():
    seen = {}
    for *_, t in ALL:
        same = (t.title, t.source, t.kind, t.cost)
        assert seen.setdefault(t.url, same) == same


def test_saving_does_not_change_a_file():
    """What the Manage page writes is what is already in the repository, so diffs stay small."""
    for path in catalog.paths():
        file = settings.content_dir / "paths" / f"{path.slug}.yaml"
        before = file.read_text()
        catalog.save(path)
        assert file.read_text() == before


def test_mistakes_name_the_file(anon):
    file = settings.content_dir / "paths" / "broken.yaml"
    file.write_text(yaml.dump({"slug": "broken", "title": "X", "stages": [{"title": "Y", "tutorials": [{"title": "Z"}]}]}))
    try:
        response = anon.get("/api/library")
        assert response.status_code == 500
        assert "broken.yaml" in response.json()["detail"] and "url" in response.json()["detail"]
    finally:
        file.unlink()
    assert anon.get("/api/library").status_code == 200


@pytest.mark.parametrize(
    "url, expected",
    [
        ("https://www.youtube.com/watch?v=C0KBu2ihp-s&t=12s", "https://www.youtube.com/watch?v=C0KBu2ihp-s"),
        ("https://youtu.be/C0KBu2ihp-s?si=abc", "https://www.youtube.com/watch?v=C0KBu2ihp-s"),
        ("https://www.youtube.com/live/C0KBu2ihp-s", "https://www.youtube.com/watch?v=C0KBu2ihp-s"),
        ("https://m.youtube.com/playlist?list=PLn8PRpmsu08oOLBVYYIwwN_nvuyUqEjrj", "https://www.youtube.com/playlist?list=PLn8PRpmsu08oOLBVYYIwwN_nvuyUqEjrj"),
        ("https://www.youtube.com/@JdeRobot", None),
        ("https://youtube.com.example.org/watch?v=C0KBu2ihp-s", None),
        ("file:///etc/passwd", None),
        ("https://example.org/watch?v=C0KBu2ihp-s", None),
    ],
)
def test_youtube_links(url, expected):
    found = links.youtube(url)
    assert (found and found["url"]) == expected
