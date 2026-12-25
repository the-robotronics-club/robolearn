"""Learning together: who can join, what members see of each other, and what stays private."""

from datetime import date, timedelta

import pytest

from robolearn import catalog
from robolearn.api import groups
from robolearn.db import SessionLocal
from robolearn.models import Group, Member

DAY = timedelta(days=1)


def start(client, **changes):
    response = client.post("/api/groups", json={"name": "Night shift", "path": "drones", "pace": 7, "open": True} | changes)
    assert response.status_code == 201, response.text
    return response.json()


def moved_back(code, days):
    """As if the group had started some days ago."""
    with SessionLocal() as db:
        db.query(Group).filter(Group.code == code).update({"since": date.today() - days * DAY})
        db.commit()


def test_a_group_takes_a_path_together(client_for, anon):
    ann, bob = client_for(), client_for()
    group = start(ann)
    code, url = group["code"], f"/api/groups/{group['code']}"
    assert group["member"] and group["keeper"] and [m["you"] for m in group["members"]] == [True]
    assert (group["stage"], group["until"]) == (0, (date.today() + 6 * DAY).isoformat())
    assert code in [g["code"] for g in ann.get("/api/groups").json()["mine"]]

    # Before joining, the link shows what the group is about, but not who is in it.
    for client in (anon, bob):
        seen = client.get(url).json()
        assert (seen["name"], seen["path"], seen["count"], seen["member"]) == ("Night shift", "drones", 1, False)
        assert "members" not in seen and "recent" not in seen and ann.username not in str(seen)
        assert code in [g["code"] for g in client.get("/api/groups").json()["others"]]
    assert anon.post(url + "/join").status_code == 401

    # Members see each other's ticks in this path, and nothing from other paths.
    here = [t.url for t in catalog.get("drones").stages[0].tutorials][:2]
    elsewhere = next(iter(catalog.urls(catalog.get("legged")) - catalog.urls(catalog.get("drones"))))
    bob.put("/api/progress", json={"done": [here[0], elsewhere]})
    joined = bob.post(url + "/join").json()
    assert [m["name"] for m in joined["members"]] == [ann.username, bob.username], "in the order they joined"
    assert not joined["keeper"] and joined["members"][0]["keeper"]
    seen = ann.get(url).json()
    assert [m["done"] for m in seen["members"]] == [[], [here[0]]]
    assert seen["recent"] == [{"id": seen["members"][1]["id"], "key": here[0], "on": date.today().isoformat()}]
    assert elsewhere not in str(seen) and "username" not in str(seen)
    assert bob.post(url + "/join").json()["count"] == 2, "joining twice changes nothing"


def test_a_group_with_only_a_link_is_not_listed(client_for, anon):
    ann, bob, teacher = client_for(), client_for(), client_for("instructor")
    code = start(ann, open=False)["code"]
    for client in (anon, bob):
        assert code not in [g["code"] for g in client.get("/api/groups").json()["others"]]
    assert bob.post(f"/api/groups/{code}/join").status_code == 200
    # Instructors can find it to keep order, but do not see the members' progress there.
    assert code in [g["code"] for g in teacher.get("/api/groups").json()["others"]]
    assert "members" not in teacher.get(f"/api/groups/{code}").json()
    assert bob.delete(f"/api/groups/{code}").status_code == 403
    assert teacher.delete(f"/api/groups/{code}").status_code == 204
    assert ann.get(f"/api/groups/{code}").status_code == 404


def test_groups_stay_small(client_for):
    ann = client_for()
    code = start(ann)["code"]
    for _ in range(groups.MOST_MEMBERS - 1):
        assert client_for().post(f"/api/groups/{code}/join").status_code == 200
    late = client_for()
    assert late.post(f"/api/groups/{code}/join").status_code == 409
    assert code not in [g["code"] for g in late.get("/api/groups").json()["others"]], "a full one is not offered"
    for _ in range(groups.MOST_GROUPS - 1):
        start(ann)
    assert ann.post("/api/groups", json={"name": "One more", "path": "drones"}).status_code == 409


def test_the_plan_moves_on_by_itself(client_for):
    ann = client_for()
    stages = len(catalog.get("drones").stages)
    code = start(ann)["code"]
    url = f"/api/groups/{code}"
    for days, stage in ((6, 0), (7, 1), (15, 2)):
        moved_back(code, days)
        seen = ann.get(url).json()
        assert seen["stage"] == stage and seen["until"] == (date.today() + (7 * (stage + 1) - 1 - days) * DAY).isoformat()
    moved_back(code, 7 * stages - 1)
    assert ann.get(url).json()["until"] == date.today().isoformat(), "the last day of the last stage"
    moved_back(code, 7 * stages)
    seen = ann.get(url).json()
    assert (seen["stage"], seen["until"]) == (stages - 1, None), "and then it is over"

    # The group fell behind: whoever looks after it sets where they really are.
    seen = ann.put(url, json={"name": "Slow robots", "pace": 14, "open": False, "stage": 3}).json()
    assert (seen["name"], seen["stage"], seen["until"], seen["open"]) == ("Slow robots", 3, (date.today() + 13 * DAY).isoformat(), False)
    moved_back(code, 5)
    seen = ann.put(url, json={"name": "Slower robots", "pace": 14, "open": False, "stage": 3}).json()
    assert seen["until"] == (date.today() + 8 * DAY).isoformat(), "a new name does not restart the clock"
    seen = ann.put(url, json={"name": "Slower robots", "pace": 0, "open": False, "stage": 3}).json()
    assert (seen["pace"], seen["until"]) == (0, None)


def test_whoever_looks_after_the_group(client_for):
    ann, bob, cat = client_for(), client_for(), client_for()
    code = start(ann)["code"]
    url = f"/api/groups/{code}"
    bob.post(url + "/join"), cat.post(url + "/join")
    ids = {m["name"]: m["id"] for m in ann.get(url).json()["members"]}
    change = {"name": "Mine now", "pace": 7, "open": True, "stage": 0}
    assert bob.put(url, json=change).status_code == 403
    assert bob.delete(f"{url}/members/{ids[cat.username]}").status_code == 403
    assert ann.delete(f"{url}/members/{ids[ann.username]}").status_code == 422
    assert ann.delete(f"{url}/members/999999").status_code == 404

    # Somebody who was taken out cannot see the group any more, or walk back in.
    assert ann.delete(f"{url}/members/{ids[cat.username]}").json()["count"] == 2
    assert "members" not in cat.get(url).json() and cat.get(url).json()["removed"]
    assert cat.post(url + "/join").status_code == 403
    assert code not in [g["code"] for g in cat.get("/api/groups").json()["others"] + cat.get("/api/groups").json()["mine"]]
    assert cat.put(url, json=change).status_code == 403

    # The next in line takes over. When only people who were taken out are left, the group is gone.
    assert ann.post(url + "/leave").status_code == 204
    assert bob.get(url).json()["keeper"] and bob.put(url, json=change).json()["name"] == "Mine now"
    assert ann.post(url + "/join").json()["members"][-1]["you"], "leaving is not for ever"
    ann.post(url + "/leave"), bob.post(url + "/leave")
    assert bob.get(url).status_code == 404
    with SessionLocal() as db:
        assert db.query(Member).filter(Member.user_id == ids[cat.username]).count() == 0


def test_suspended_people_are_not_shown(client_for):
    ann, bob, admin = client_for(), client_for(), client_for("admin")
    code = start(ann)["code"]
    bob.post(f"/api/groups/{code}/join")
    admin.patch(f"/api/manage/people/{ann.username}", json={"is_active": False})
    seen = bob.get(f"/api/groups/{code}").json()
    assert [m["name"] for m in seen["members"]] == [bob.username] and seen["keeper"]


def test_a_group_whose_path_is_gone_can_still_be_left(client_for, monkeypatch):
    ann = client_for()
    code = start(ann)["code"]
    real = catalog.get
    monkeypatch.setattr(catalog, "get", lambda slug: None if slug == "drones" else real(slug))
    assert code in [g["code"] for g in ann.get("/api/groups").json()["mine"]]
    seen = ann.get(f"/api/groups/{code}").json()
    assert (seen["stage"], seen["members"][0]["done"]) == (0, [])
    assert ann.post(f"/api/groups/{code}/leave").status_code == 204


@pytest.mark.parametrize("wrong", [{"path": "books-and-courses"}, {"path": "no-such-path"}, {"name": "  "}, {"name": "x" * 61}, {"pace": 3}, {"code": "mine"}])
def test_strange_groups_are_refused(client_for, wrong):
    response = client_for().post("/api/groups", json={"name": "Fine", "path": "drones", "pace": 7, "open": True} | wrong)
    assert response.status_code in (404, 422)


def test_codes_cannot_be_guessed(client_for):
    ann = client_for()
    codes = {start(ann)["code"] for _ in range(groups.MOST_GROUPS)}
    assert len(codes) == groups.MOST_GROUPS and all(len(c) == 10 for c in codes)


def test_an_invitation_has_a_title(client_for):
    from robolearn import pages

    index = '<html><head><title>RoboLearn</title>\n<meta name="description" content="Usual." />\n</head><body></body></html>'
    code = start(client_for(), name='"><script>alert(1)</script>')["code"]
    page = pages.with_preview(index, f"together/{code}", "https://club.example")
    assert "Join “" in page and "<script>" not in page
    assert '<meta property="og:title" content="RoboLearn" />' in pages.with_preview(index, "together/nowhere", "https://club.example")
    for path, title in (("together", "Learn together"), ("start", "Where do I start?")):
        assert f'<meta property="og:title" content="{title} · RoboLearn" />' in pages.with_preview(index, path, "https://club.example")
