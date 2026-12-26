"""Database tables: people and their groups, what they have finished, built, asked, suggested and written, and how often pages
are opened.

The tutorials live in content/paths/, except the text of those that members wrote."""

from __future__ import annotations

from datetime import date, datetime

from sqlalchemy import JSON, Boolean, Date, ForeignKey, String
from sqlalchemy.orm import Mapped, mapped_column, relationship

from .db import Base, UTCDateTime, utcnow

ROLES = ("student", "instructor", "admin")


class User(Base):
    __tablename__ = "users"

    id: Mapped[int] = mapped_column(primary_key=True)
    username: Mapped[str] = mapped_column(String(32), unique=True)
    # Lower-cased copy, so "Ada" and "ada" cannot both register.
    username_key: Mapped[str] = mapped_column(String(32), unique=True)
    display_name: Mapped[str] = mapped_column(String(80))
    password_hash: Mapped[str] = mapped_column(String(255))  # empty: only signs in with Google
    google_id: Mapped[str | None] = mapped_column(String(255), unique=True, index=True)  # the number of their Google account
    role: Mapped[str] = mapped_column(String(16), default="student")
    is_active: Mapped[bool] = mapped_column(Boolean, default=True)
    created_at: Mapped[datetime] = mapped_column(UTCDateTime, default=utcnow)

    @property
    def is_staff(self) -> bool:
        return self.role in ("instructor", "admin")


class AuthSession(Base):
    __tablename__ = "auth_sessions"

    token_hash: Mapped[str] = mapped_column(String(64), primary_key=True)
    user_id: Mapped[int] = mapped_column(ForeignKey("users.id", ondelete="CASCADE"), index=True)
    created_at: Mapped[datetime] = mapped_column(UTCDateTime, default=utcnow)
    expires_at: Mapped[datetime] = mapped_column(UTCDateTime)
    user: Mapped[User] = relationship()


class PasswordReset(Base):
    """A link with which one person can set a new password, once."""

    __tablename__ = "password_resets"

    token_hash: Mapped[str] = mapped_column(String(64), primary_key=True)
    user_id: Mapped[int] = mapped_column(ForeignKey("users.id", ondelete="CASCADE"))
    expires_at: Mapped[datetime] = mapped_column(UTCDateTime)
    user: Mapped[User] = relationship()


class Completion(Base):
    """Something finished: the address of a tutorial or a video, so one tick counts in every path, or a project key."""

    __tablename__ = "completions"

    user_id: Mapped[int] = mapped_column(ForeignKey("users.id", ondelete="CASCADE"), primary_key=True)
    url: Mapped[str] = mapped_column(String(500), primary_key=True)
    done_at: Mapped[datetime] = mapped_column(UTCDateTime, default=utcnow)


class Helped(Base):
    """One person saying that one tutorial helped them."""

    __tablename__ = "helped"

    user_id: Mapped[int] = mapped_column(ForeignKey("users.id", ondelete="CASCADE"), primary_key=True)
    url: Mapped[str] = mapped_column(String(500), primary_key=True)
    at: Mapped[datetime] = mapped_column(UTCDateTime, default=utcnow)


class Build(Base):
    """Something a member built: a link to its page on another site. The picture stays on that site."""

    __tablename__ = "builds"

    id: Mapped[int] = mapped_column(primary_key=True)
    url: Mapped[str] = mapped_column(String(500), unique=True)
    site: Mapped[str] = mapped_column(String(40))
    title: Mapped[str] = mapped_column(String(200))
    author: Mapped[str] = mapped_column(String(80), default="")  # as the page says, not always the member
    image: Mapped[str] = mapped_column(String(500), default="")
    project: Mapped[str] = mapped_column(String(150), default="")  # the same key as a tick, if it is one of ours
    note: Mapped[str] = mapped_column(String(300), default="")
    user_id: Mapped[int] = mapped_column(ForeignKey("users.id", ondelete="CASCADE"))
    created_at: Mapped[datetime] = mapped_column(UTCDateTime, default=utcnow)
    user: Mapped[User] = relationship()


class Post(Base):
    """A question about a project, or an answer to one (then it has a parent)."""

    __tablename__ = "posts"

    id: Mapped[int] = mapped_column(primary_key=True)
    project: Mapped[str] = mapped_column(String(150), index=True)
    parent_id: Mapped[int | None] = mapped_column(ForeignKey("posts.id", ondelete="CASCADE"), index=True)
    body: Mapped[str] = mapped_column(String(2000))  # empty: taken back by its author after others had answered
    user_id: Mapped[int] = mapped_column(ForeignKey("users.id", ondelete="CASCADE"))
    created_at: Mapped[datetime] = mapped_column(UTCDateTime, default=utcnow)
    user: Mapped[User] = relationship()


class Lesson(Base):
    """A tutorial that a member wrote. Once published, the file of a path lists it like any other, as /tutorials/<code>."""

    __tablename__ = "lessons"

    id: Mapped[int] = mapped_column(primary_key=True)
    code: Mapped[str] = mapped_column(String(10), unique=True)
    user_id: Mapped[int] = mapped_column(ForeignKey("users.id", ondelete="CASCADE"), index=True)
    # draft: being written; waiting: for an instructor; back: sent back with a remark; live: readers see the latest version
    state: Mapped[str] = mapped_column(String(8), default="draft")
    version: Mapped[int] = mapped_column(default=1)  # goes up with every change
    draft: Mapped[dict] = mapped_column(JSON)  # a schemas.LessonText
    live: Mapped[dict | None] = mapped_column(JSON(none_as_null=True))  # what readers see while the draft moves on
    remark: Mapped[str] = mapped_column(String(1000), default="")
    changed_at: Mapped[datetime] = mapped_column(UTCDateTime, default=utcnow)
    published_at: Mapped[datetime | None] = mapped_column(UTCDateTime)
    user: Mapped[User] = relationship()


class Picture(Base):
    """A picture in a tutorial. The file is in the data folder; see pictures.py."""

    __tablename__ = "pictures"

    name: Mapped[str] = mapped_column(String(40), primary_key=True)
    user_id: Mapped[int] = mapped_column(ForeignKey("users.id", ondelete="CASCADE"), index=True)
    size: Mapped[int] = mapped_column()  # bytes
    created_at: Mapped[datetime] = mapped_column(UTCDateTime, default=utcnow)


class Group(Base):
    """A few people who take one path together. Whoever has been in it the longest looks after it."""

    __tablename__ = "study_groups"

    id: Mapped[int] = mapped_column(primary_key=True)
    code: Mapped[str] = mapped_column(String(32), unique=True)  # part of its address, and all it takes to join
    name: Mapped[str] = mapped_column(String(60))
    path: Mapped[str] = mapped_column(String(64), index=True)
    open: Mapped[bool] = mapped_column(Boolean)  # listed for everyone, or only reached by its link
    # The plan: on the day `since` the group was at `stage`, counted from 0, and every `pace` days it moves on. 0: no plan.
    pace: Mapped[int] = mapped_column(default=0)
    stage: Mapped[int] = mapped_column(default=0)
    since: Mapped[date] = mapped_column(Date)
    created_at: Mapped[datetime] = mapped_column(UTCDateTime, default=utcnow)
    members: Mapped[list[Member]] = relationship(back_populates="group", order_by="Member.joined_at, Member.user_id", cascade="all, delete-orphan")


class Member(Base):
    __tablename__ = "study_members"

    group_id: Mapped[int] = mapped_column(ForeignKey("study_groups.id", ondelete="CASCADE"), primary_key=True)
    user_id: Mapped[int] = mapped_column(ForeignKey("users.id", ondelete="CASCADE"), primary_key=True, index=True)
    joined_at: Mapped[datetime] = mapped_column(UTCDateTime, default=utcnow)
    removed: Mapped[bool] = mapped_column(Boolean, default=False)  # kept, so that they cannot walk back in
    group: Mapped[Group] = relationship(back_populates="members")
    user: Mapped[User] = relationship()


class Count(Base):
    """How often something happened on one day, such as a page being opened. Never who did it."""

    __tablename__ = "visit_counts"

    day: Mapped[date] = mapped_column(Date, primary_key=True)
    what: Mapped[str] = mapped_column(String(520), primary_key=True)
    n: Mapped[int] = mapped_column()


class Suggestion(Base):
    """What a visitor or the weekly link check sent in. It is kept until an instructor deals with it."""

    __tablename__ = "suggestions"

    id: Mapped[int] = mapped_column(primary_key=True)
    kind: Mapped[str] = mapped_column(String(16))  # tutorial or problem
    url: Mapped[str] = mapped_column(String(500))
    note: Mapped[str] = mapped_column(String(500), default="")
    path: Mapped[str] = mapped_column(String(64), default="")
    automatic: Mapped[bool] = mapped_column(Boolean, default=False)  # found by the link check
    user_id: Mapped[int | None] = mapped_column(ForeignKey("users.id", ondelete="SET NULL"))
    created_at: Mapped[datetime] = mapped_column(UTCDateTime, default=utcnow)
    user: Mapped[User | None] = relationship()
