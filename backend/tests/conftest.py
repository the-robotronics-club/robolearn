"""Tests run against a throwaway database and a copy of content/, so nothing real is touched."""

import os
import shutil
import tempfile
from pathlib import Path

_TEMP = Path(tempfile.mkdtemp(prefix="robolearn-test-"))
shutil.copytree(Path(__file__).resolve().parents[2] / "content", _TEMP / "content")
os.environ["ROBOLEARN_DATA_DIR"] = str(_TEMP / "data")
os.environ["ROBOLEARN_CONTENT_DIR"] = str(_TEMP / "content")
for name in ("DATABASE_URL", "ROBOLEARN_BACKUP_DIR", "GOOGLE_CLIENT_ID", "GOOGLE_CLIENT_SECRET"):
    os.environ.pop(name, None)

import uuid  # noqa: E402

import pytest  # noqa: E402
from fastapi.testclient import TestClient  # noqa: E402

from robolearn import limits  # noqa: E402
from robolearn.cli import migrate  # noqa: E402
from robolearn.db import SessionLocal, engine  # noqa: E402
from robolearn.main import app  # noqa: E402
from robolearn.models import User  # noqa: E402


@pytest.fixture(scope="session", autouse=True)
def database():
    migrate(None)
    yield
    engine.dispose()
    shutil.rmtree(_TEMP, ignore_errors=True)


@pytest.fixture(autouse=True)
def fresh_limits():
    for limit in (limits.GUESSES, limits.GUESSES_IN_ALL, limits.SIGN_UPS, limits.SUGGESTIONS, limits.POSTS, limits.PICTURES, limits.VISITS):
        limit.clear()


@pytest.fixture
def client_for():
    """client_for("instructor") returns a client signed in as a new user with that role."""

    def make(role: str = "student") -> TestClient:
        client = TestClient(app)
        name = f"{role[:5]}-{uuid.uuid4().hex[:8]}"
        response = client.post("/api/auth/register", json={"username": name, "password": "correct horse"})
        assert response.status_code == 201, response.text
        client.username = name
        with SessionLocal() as db:
            db.query(User).filter(User.username == name).update({"role": role})
            db.commit()
        return client

    return make


@pytest.fixture
def anon():
    return TestClient(app)
