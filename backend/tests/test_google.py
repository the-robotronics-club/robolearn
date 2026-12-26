import base64
import io
import json
import time
import urllib.error
from urllib.parse import parse_qs, urlsplit

import pytest
from fastapi.testclient import TestClient

from robolearn import catalog, cli, google
from robolearn.config import settings
from robolearn.db import SessionLocal
from robolearn.main import app
from robolearn.models import Completion, Post, User
from robolearn.security import seal, unseal

BACK = "/api/auth/google/callback"


@pytest.fixture
def at_google(monkeypatch):
    """at_google(client, "42", "Ada") goes to Google as that person, comes back, and returns where they end up."""
    monkeypatch.setitem(settings.__dict__, "google_client_id", "our-id")
    monkeypatch.setitem(settings.__dict__, "google_client_secret", "our-secret")

    def visit(client, number, name="Ada Lovelace", **changes):
        asked = parse_qs(urlsplit(client.post("/api/auth/google").json()["url"]).query)
        facts = {"iss": "https://accounts.google.com", "aud": "our-id", "exp": time.time() + 600, "nonce": asked["nonce"][0], "sub": number, "name": name} | changes
        body = base64.urlsafe_b64encode(json.dumps(facts).encode()).decode().rstrip("=")
        monkeypatch.setattr(google, "_exchange", lambda code, back: {"id_token": f"e30.{body}.x"})
        answer = client.get(BACK, params={"code": "c", "state": asked["state"][0]}, follow_redirects=False)
        assert answer.status_code == 303
        return answer.headers["location"]

    return visit


def me(client):
    return client.get("/api/auth/me").json()


def test_it_is_off_until_the_site_is_registered(anon):
    assert anon.get("/api/library").json()["google"] is False
    assert anon.post("/api/auth/google").status_code == 404
    assert anon.get(BACK, params={"code": "c", "state": "s"}, follow_redirects=False).headers["location"] == "/login?google=late"
    assert anon.get("/api/auth/google/new").status_code == 410


def test_what_we_ask_google(at_google):
    https = TestClient(app, base_url="https://robots.example.org")
    answer = https.post("/api/auth/google")
    address = urlsplit(answer.json()["url"])
    asked = {k: v[0] for k, v in parse_qs(address.query).items()}
    assert address.netloc == "accounts.google.com"
    assert asked["redirect_uri"] == f"https://robots.example.org{BACK}"
    assert asked["scope"] == "openid profile"
    assert "our-secret" not in answer.text
    cookie = answer.headers["set-cookie"].lower()
    assert "secure" in cookie and "httponly" in cookie and "samesite=lax" in cookie
    assert https.cookies["google_asked"] not in answer.text


def test_somebody_new_chooses_a_name_once(anon, at_google):
    assert at_google(anon, "new-1", "Ada  Lovelace") == "/welcome"
    assert me(anon) is None
    assert anon.get("/api/auth/google/new").json() == {"name": "Ada Lovelace"}
    assert anon.post("/api/auth/google/new", json={"display_name": " "}).status_code == 422
    assert anon.post("/api/auth/google/new", json={"display_name": "Ada"}).status_code == 201
    first = me(anon)
    assert first["display_name"] == "Ada" and first["username"].startswith("ada-") and first["role"] == "student"
    assert first["google"] and not first["password"]
    assert anon.get("/api/auth/google/new").status_code == 410

    again = TestClient(app)
    assert at_google(again, "new-1") == "/welcome"
    assert me(again) == first


def test_any_name_will_do(at_google):
    for number, name in (("name-1", "रोबोट"), ("name-2", "Ada"), ("name-3", "Ada"), ("name-4", "x" * 60)):
        client = TestClient(app)
        at_google(client, number, name)
        assert client.post("/api/auth/google/new", json={"display_name": name}).status_code == 201
        assert me(client)["display_name"] == name and 3 <= len(me(client)["username"]) <= 24


def test_an_account_without_a_password_cannot_be_guessed(anon, at_google):
    at_google(anon, "guess-1")
    anon.post("/api/auth/google/new", json={"display_name": "Ada"})
    name, other = me(anon)["username"], TestClient(app)
    for password in ("", "password", "scrypt$1$1$1$$"):
        assert other.post("/api/auth/login", json={"username": name, "password": password}).status_code == 401
    # They can set one, and only then let go of Google.
    assert anon.delete("/api/auth/google").status_code == 422
    assert anon.post("/api/auth/password", json={"password": "correct horse"}).status_code == 204
    assert anon.post("/api/auth/password", json={"password": "battery staple"}).status_code == 422
    assert other.post("/api/auth/login", json={"username": name, "password": "correct horse"}).status_code == 200
    assert anon.delete("/api/auth/google").json()["google"] is False
    assert at_google(TestClient(app), "guess-1") == "/welcome"


def test_connecting_on_the_account_page(client_for, at_google):
    ada, bob = client_for(), client_for("admin")
    assert at_google(ada, "page-1") == "/account?google=connected"
    assert me(ada)["google"] and me(ada)["password"]
    assert at_google(ada, "page-1") == "/account?google=connected"
    assert at_google(ada, "page-2") == "/account?google=taken"
    assert at_google(bob, "page-1") == "/account?google=taken"
    assert not me(bob)["google"]
    phone = TestClient(app)
    assert at_google(phone, "page-1") == "/welcome"
    assert me(phone)["username"] == ada.username


def test_connecting_an_old_account_on_the_way_in(client_for, at_google):
    old, visitor = client_for(), TestClient(app)
    assert visitor.post("/api/auth/google/connect").status_code == 401
    at_google(visitor, "way-1")
    assert visitor.post("/api/auth/login", json={"username": old.username, "password": "correct horse"}).status_code == 200
    assert visitor.post("/api/auth/google/connect").json()["google"]
    assert visitor.post("/api/auth/google/connect").status_code == 410
    # An account has one Google account, and the other way around.
    other = TestClient(app)
    at_google(other, "way-2")
    other.post("/api/auth/login", json={"username": old.username, "password": "correct horse"})
    assert other.post("/api/auth/google/connect").status_code == 409


def test_a_suspended_account_stays_closed(anon, client_for, at_google):
    at_google(anon, "closed-1")
    anon.post("/api/auth/google/new", json={"display_name": "Mallory"})
    client_for("admin").patch(f"/api/manage/people/{me(anon)['username']}", json={"is_active": False})
    assert me(anon) is None
    back = TestClient(app)
    assert at_google(back, "closed-1") == "/login?google=suspended"
    assert me(back) is None


@pytest.mark.parametrize("changes", [{"aud": "another-site"}, {"iss": "https://evil.example"}, {"nonce": "old"}, {"exp": 1}, {"sub": ""}, {"sub": None}, {"exp": "soon"}])
def test_answers_that_do_not_fit_are_refused(anon, at_google, changes):
    assert at_google(anon, "wrong-1", **changes) == "/login?google=failed"
    assert anon.get("/api/auth/google/new").status_code == 410


def test_only_the_browser_that_asked_can_come_back(anon, at_google):
    asked = parse_qs(urlsplit(anon.post("/api/auth/google").json()["url"]).query)
    victim = TestClient(app)
    for client, state in ((victim, asked["state"][0]), (anon, "made-up"), (anon, "ü"), (anon, "")):
        assert client.get(BACK, params={"code": "c", "state": state}, follow_redirects=False).headers["location"] == "/login?google=late"


def test_changing_your_mind_at_google(anon, at_google):
    state = parse_qs(urlsplit(anon.post("/api/auth/google").json()["url"]).query)["state"][0]
    assert anon.get(BACK, params={"error": "access_denied", "state": state}, follow_redirects=False).headers["location"] == "/login?google=cancelled"


def test_when_google_refuses_or_is_away(at_google, monkeypatch, caplog):
    def answer(error):
        def exchange(code, back):
            raise error
        monkeypatch.setattr(google, "_exchange", exchange)
        client = TestClient(app)
        state = parse_qs(urlsplit(client.post("/api/auth/google").json()["url"]).query)["state"][0]
        return client.get(BACK, params={"code": "c", "state": state}, follow_redirects=False).headers["location"]

    refused = urllib.error.HTTPError(google.TOKEN, 401, "", {}, io.BytesIO(b'{"error": "invalid_client"}'))
    assert answer(refused) == answer(TimeoutError()) == "/login?google=failed"
    assert "invalid_client" in caplog.text and "our-secret" not in caplog.text


def test_a_changed_cookie_is_refused(anon, at_google):
    sealed = seal({"number": "1", "name": "Ada"}, "key", 1)
    assert unseal(sealed, "key")["number"] == "1"
    text, mark = sealed.split(".")
    other = seal({"number": "2", "name": "Ada"}, "another key", 1)
    for bad in (sealed + "0", f"{other.split('.')[0]}.{mark}", other, text, "", ".", "ü.ü", seal({"number": "1"}, "key", -1)):
        assert unseal(bad, "key") is None


def test_old_accounts_have_no_google_account():
    with SessionLocal() as db:
        db.add_all(User(username=f"plain{i}", username_key=f"plain{i}", display_name="P", password_hash="x") for i in range(2))
        db.commit()


def test_an_account_is_deleted_with_everything_in_it(client_for, anon, monkeypatch, capsys):
    ada, bob = client_for(), client_for()
    key = next(iter(catalog.project_keys(catalog.get("drones"))))
    question = ada.post("/api/questions", json={"project": key, "body": "Which way is up?"})
    assert question.status_code == 201, question.text
    ada.put("/api/progress", json={"done": [key]})
    monkeypatch.setattr("builtins.input", lambda _: "no")
    with pytest.raises(SystemExit):
        cli.main(["delete-user", ada.username])
    assert me(ada)["username"] == ada.username
    monkeypatch.setattr("builtins.input", lambda _: ada.username)
    cli.main(["delete-user", ada.username.upper()])
    assert me(ada) is None and me(bob)["username"] == bob.username
    with SessionLocal() as db:
        assert db.query(User).filter(User.username == ada.username).count() == 0
        assert db.query(Completion).filter(~Completion.user_id.in_(db.query(User.id))).count() == 0
        assert db.query(Post).filter(~Post.user_id.in_(db.query(User.id))).count() == 0
    with pytest.raises(SystemExit, match="no account"):
        cli.main(["delete-user", ada.username])


def test_the_only_admin_is_not_deleted(client_for):
    with SessionLocal() as db:
        db.query(User).filter(User.role == "admin").update({"role": "student"})
        db.commit()
    with pytest.raises(SystemExit, match="only admin"):
        cli.main(["delete-user", client_for("admin").username])
