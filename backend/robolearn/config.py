"""Runtime configuration, read once from environment variables."""

from __future__ import annotations

import os
from dataclasses import dataclass, field
from pathlib import Path

REPO_ROOT = Path(__file__).resolve().parents[2]


def _bool(name: str, default: bool) -> bool:
    raw = os.environ.get(name)
    return default if raw is None else raw.strip().lower() in {"1", "true", "yes", "on"}


@dataclass(frozen=True)
class Settings:
    site_name: str = field(default_factory=lambda: os.environ.get("SITE_NAME", "RoboLearn"))
    data_dir: Path = field(
        default_factory=lambda: Path(os.environ.get("ROBOLEARN_DATA_DIR", REPO_ROOT / "data"))
    )
    content_dir: Path = field(
        default_factory=lambda: Path(os.environ.get("ROBOLEARN_CONTENT_DIR", REPO_ROOT / "content"))
    )
    frontend_dist: Path = field(
        default_factory=lambda: Path(
            os.environ.get("ROBOLEARN_FRONTEND_DIST", REPO_ROOT / "frontend" / "dist")
        )
    )
    # Copies on the same disk do not survive a broken disk. Point this at a synced folder or another drive.
    backup_dir_override: str | None = field(default_factory=lambda: os.environ.get("ROBOLEARN_BACKUP_DIR"))
    # The daily backup and the weekly link check, done by the server itself.
    chores: bool = field(default_factory=lambda: _bool("ROBOLEARN_CHORES", True))
    database_url_override: str | None = field(default_factory=lambda: os.environ.get("DATABASE_URL"))
    # Cookies are always secure over HTTPS. Set COOKIE_SECURE=1 if a proxy does not say that it uses HTTPS.
    cookie_secure: bool = field(default_factory=lambda: _bool("COOKIE_SECURE", False))
    session_days: int = field(default_factory=lambda: int(os.environ.get("SESSION_DAYS", "14")))
    # From the Google Cloud console. With both, people can sign in with Google; see the README.
    google_client_id: str = field(default_factory=lambda: os.environ.get("GOOGLE_CLIENT_ID", "").strip())
    google_client_secret: str = field(default_factory=lambda: os.environ.get("GOOGLE_CLIENT_SECRET", "").strip(), repr=False)

    @property
    def google(self) -> bool:
        return bool(self.google_client_id and self.google_client_secret)

    @property
    def backup_dir(self) -> Path:
        return Path(self.backup_dir_override or self.data_dir / "backups")

    @property
    def database_url(self) -> str:
        return self.database_url_override or f"sqlite:///{self.data_dir / 'robolearn.db'}"


settings = Settings()
