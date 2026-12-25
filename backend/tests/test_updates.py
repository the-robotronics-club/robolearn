import dataclasses
import shutil

import pytest
import yaml

from robolearn import catalog, updates
from robolearn.config import settings
from robolearn.schemas import Tutorial


@pytest.fixture
def server(tmp_path, monkeypatch):
    """image is what a new version brings; the site itself uses a folder that is empty at first."""
    image = tmp_path / "image"
    shutil.copytree(settings.content_dir, image)
    there = dataclasses.replace(settings, data_dir=tmp_path / "data", content_dir=tmp_path / "data" / "content")
    monkeypatch.setattr(updates, "settings", there), monkeypatch.setattr(catalog, "settings", there), monkeypatch.setattr(catalog, "_cache", {})
    return image


def update(image) -> list[str]:
    return list(updates.update_content(image))


def edit(image, slug: str, title: str) -> None:
    """Somebody changes a path on GitHub."""
    file = image / "paths" / f"{slug}.yaml"
    file.write_text(yaml.safe_dump(yaml.safe_load(file.read_text()) | {"title": title}))


def on_the_site(slug: str, change) -> None:
    path = catalog.get(slug).model_copy(deep=True)
    change(path)
    catalog.save(path)


def test_the_first_start_brings_everything(server):
    assert all(line.endswith(": added") for line in update(server))
    assert {p.slug for p in catalog.paths()} == {f.stem for f in (server / "paths").glob("*.yaml")}
    assert catalog.challenges() and catalog.playlists()
    assert update(server) == [], "a restart changes nothing"


def test_new_versions_and_edits_on_the_site(server):
    update(server)
    on_the_site("drones", lambda p: setattr(p, "title", "Our drones"))
    on_the_site("robot-arms", lambda p: None)  # saved without a change, which only alters the layout of the file
    catalog.delete("foundations")
    for slug in ("drones", "robot-arms", "foundations"):
        edit(server, slug, "New title")
    assert update(server) == [
        "paths/drones.yaml: the new version was not used, because it was changed on the site",
        "paths/foundations.yaml: left out, because it was deleted on the site",
        "paths/robot-arms.yaml: updated",
    ]
    assert catalog.get("drones").title == "Our drones" and catalog.get("robot-arms").title == "New title" and catalog.get("foundations") is None
    assert update(server) == [], "said once"
    edit(server, "drones", "Newer title")
    assert len(update(server)) == 1 and catalog.get("drones").title == "Our drones"


def test_tutorials_by_members_survive(server):
    update(server)
    ours = Tutorial(title="By a member", url="/tutorials/aaaaaaaaaa", source="Ann", kind="guide")
    on_the_site("drones", lambda p: p.stages[2].tutorials.append(ours))
    third = catalog.get("drones").stages[2].title
    assert update(server) == []
    file = server / "paths" / "drones.yaml"
    new = yaml.safe_load(file.read_text())
    new["stages"].insert(0, {"title": "A new first stage", "tutorials": []})
    file.write_text(yaml.safe_dump(new))
    assert update(server) == ["paths/drones.yaml: updated"]
    assert [s.title for s in catalog.get("drones").stages if ours in s.tutorials] == [third]
    assert catalog.get("drones").stages[0].title == "A new first stage"
    file.unlink()
    assert update(server) == ["paths/drones.yaml: kept, because there are tutorials by members in it"]


def test_what_a_new_version_drops(server):
    update(server)
    on_the_site("drones", lambda p: setattr(p, "title", "Our drones"))
    for slug in ("drones", "robot-arms"):
        (server / "paths" / f"{slug}.yaml").unlink()
    assert update(server) == ["paths/robot-arms.yaml: removed"]
    assert catalog.get("drones") and not catalog.get("robot-arms")


def test_without_docker_there_is_one_folder(server, monkeypatch):
    assert update(updates.settings.content_dir) == []
    assert not (updates.settings.data_dir / "content.json").exists()
