"""Command line: robolearn <command>. Run with --help for the list."""

from __future__ import annotations

import argparse
import getpass
import logging
import os
import sys

from sqlalchemy import select

from .config import REPO_ROOT, settings


def migrate(_args) -> None:
    from alembic import command
    from alembic.config import Config

    config = Config(str(REPO_ROOT / "backend" / "alembic.ini"))
    config.set_main_option("script_location", str(REPO_ROOT / "backend" / "migrations"))
    command.upgrade(config, "head")


def check_links(_args) -> None:
    from .links import check_all

    count = {"ok": 0, "broken": 0, "unsure": 0}
    for state, why, title, url in check_all():
        count[state] += 1
        if state != "ok":
            print(f"{state:7} {title}: {why}\n        {url}")
    print(f"{count['ok']} working, {count['broken']} broken, {count['unsure']} to check by hand")
    if count["broken"]:
        sys.exit(1)


def backup(_args) -> None:
    from . import chores

    print(f"Saved {chores.back_up()}")


def update_playlists(_args) -> None:
    from .links import update_playlists as update

    lines = 0
    for line in update():
        lines += 1
        print(line, flush=True)
    print(f"{lines} playlists changed or need a look" if lines else "Every playlist is up to date")


def update_content(_args) -> None:
    from .updates import update_content as update

    for line in update(REPO_ROOT / "content"):
        print(line, flush=True)


def serve(args) -> None:
    import uvicorn

    # A tunnel or proxy on this computer may say who the visitor is, and that they came over HTTPS. In Docker, it has another address.
    uvicorn.run(
        "robolearn.main:app", host=args.host, port=args.port, reload=args.reload,
        proxy_headers=True, forwarded_allow_ips=os.environ.get("FORWARDED_ALLOW_IPS", "127.0.0.1"),
    )


def create_user(args) -> None:
    from .db import SessionLocal
    from .models import User
    from .schemas import RegisterIn
    from .security import hash_password

    password = os.environ.get("ROBOLEARN_PASSWORD") or getpass.getpass("Password (8+ characters): ")
    body = RegisterIn(username=args.username, password=password)
    with SessionLocal() as db:
        user = db.scalar(select(User).where(User.username_key == body.username.lower()))
        if user is None:
            user = User(
                username=body.username, username_key=body.username.lower(), display_name=body.username
            )
            db.add(user)
        user.password_hash, user.role, user.is_active = hash_password(password), args.role, True
        db.commit()
    print(f"{args.username} is ready with the role '{args.role}'")


def delete_user(args) -> None:
    from sqlalchemy import func

    from .db import SessionLocal
    from .models import User

    with SessionLocal() as db:
        user = db.scalar(select(User).where(User.username_key == args.username.lower()))
        if user is None:
            sys.exit(f"There is no account named {args.username}")
        if user.role == "admin" and db.scalar(select(func.count()).select_from(User).where(User.role == "admin")) == 1:
            sys.exit("This is the only admin. Make somebody else an admin first.")
        print(f"This deletes {user.username} ({user.display_name}) with their progress, posts and tutorials, and the answers under their questions.")
        if input("Type the username to go on: ").strip().lower() != user.username_key:
            sys.exit("Nothing was deleted")
        db.delete(user)
        db.commit()
    print("Deleted. It stays in the daily backups until those are replaced, after 14 days.")


def main(argv: list[str] | None = None) -> None:
    parser = argparse.ArgumentParser(prog="robolearn", description=__doc__)
    commands = parser.add_subparsers(dest="command", required=True)

    commands.add_parser("migrate", help="create or upgrade the database").set_defaults(run=migrate)
    p = commands.add_parser("check-links", help="check that every tutorial is still online")
    p.set_defaults(run=check_links)
    p = commands.add_parser("backup", help="copy the database into the backup folder now")
    p.set_defaults(run=backup)
    p = commands.add_parser("update-playlists", help="fetch the list of videos in every playlist again")
    p.set_defaults(run=update_playlists)
    p = commands.add_parser("update-content", help="bring new paths and challenges to a separate content folder, as in Docker")
    p.set_defaults(run=update_content)
    p = commands.add_parser("serve", help="run the web server")
    p.add_argument("--host", default="127.0.0.1")
    p.add_argument("--port", type=int, default=8000)
    p.add_argument("--reload", action="store_true")
    p.set_defaults(run=serve)
    p = commands.add_parser("create-user", help="create a user, or reset their password and role")
    p.add_argument("username")
    p.add_argument("--role", choices=("student", "instructor", "admin"), default="student")
    p.set_defaults(run=create_user)

    logging.basicConfig(level=logging.INFO, format="%(asctime)s %(levelname)s %(name)s: %(message)s")
    logging.getLogger("alembic.runtime.plugins").setLevel(logging.WARNING)  # a list of parts that nobody asked for
    p = commands.add_parser("delete-user", help="delete an account with everything in it, when its owner asks for that")
    p.add_argument("username")
    p.set_defaults(run=delete_user)
    args = parser.parse_args(argv)
    try:
        args.run(args)
    except (RuntimeError, ValueError) as exc:
        sys.exit(f"error: {exc}")


if __name__ == "__main__":
    main()
