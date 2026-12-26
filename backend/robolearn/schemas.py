"""Request bodies, and the shape of the files in content/paths/."""

from __future__ import annotations

import re
from typing import Annotated, Literal

from pydantic import AfterValidator, BaseModel, ConfigDict, Field, StringConstraints, model_validator


def _http_url(value: str) -> str:
    """A web address, or that of a tutorial which a member wrote here."""
    if not value.startswith(("https://", "http://")) and not re.fullmatch(r"/tutorials/[a-z0-9]{10}", value):
        raise ValueError("must start with https:// or http://")
    return value


def _text(low: int, high: int):
    return Annotated[str, StringConstraints(strip_whitespace=True, min_length=low, max_length=high)]


Slug = Annotated[str, StringConstraints(pattern=r"^[a-z0-9]+(-[a-z0-9]+)*$", max_length=64)]
Url = Annotated[str, StringConstraints(strip_whitespace=True, max_length=500), AfterValidator(_http_url)]


PICTURE = r"[a-z0-9]{16}-\d{1,4}x\d{1,4}\.jpg"  # a name from pictures.py, which says how large it is


class Strict(BaseModel):
    model_config = ConfigDict(extra="forbid")


class Tutorial(Strict):
    title: _text(1, 160)
    url: Url
    source: _text(1, 60)  # who made it: a channel, a site, a university or the authors
    kind: Literal["video", "playlist", "course", "guide", "exercise", "book"]
    level: Literal["beginner", "intermediate", "advanced"] = "beginner"
    length: _text(0, 40) = ""
    cost: Literal["free", "signup", "trial", "paid"] = "free"
    tools: list[_text(1, 30)] = Field(default_factory=list, max_length=8)
    # The picture: a YouTube video id; for a book, "isbn:" and its 13 digits, which shows the cover from Google Books;
    # for a tutorial written here, "picture:" and the name of its first picture
    cover: Annotated[str, StringConstraints(pattern=rf"^([\w-]{{11}}|isbn:\d{{13}}|picture:{PICTURE})?$")] = ""
    note: _text(0, 300) = ""


class Project(Strict):
    """Something to build at the end of a stage. Nobody marks it: learners tick it when it works."""

    slug: Slug  # ticks are stored under this, so do not change it once people have started
    title: _text(1, 100)
    brief: _text(1, 500)
    goals: list[_text(1, 200)] = Field(min_length=1, max_length=6)  # "You are done when..."
    tip: _text(0, 400) = ""
    tools: list[_text(1, 30)] = Field(default_factory=list, max_length=8)
    helps: list[Url] = Field(default_factory=list, max_length=6)  # tutorials, from any path


class Stage(Strict):
    title: _text(1, 100)
    summary: _text(0, 300) = ""
    tutorials: list[Tutorial] = Field(default_factory=list)
    project: Project | None = None
    challenge: Slug | Literal[""] = ""  # a file in content/challenges/


class LearningPath(Strict):
    slug: Slug
    title: _text(1, 80)
    summary: _text(0, 300) = ""
    position: int = 0
    shelf: bool = False  # a list to choose from, such as books, instead of a path to follow from start to end
    stages: list[Stage] = Field(default_factory=list)

    @model_validator(mode="after")
    def _projects_are_distinct(self) -> LearningPath:
        slugs = [s.project.slug for s in self.stages if s.project]
        if twice := {s for s in slugs if slugs.count(s) > 1}:
            raise ValueError(f"two projects have the same name: {', '.join(sorted(twice))}")
        return self


class Challenge(Strict):
    """A small robot problem that checks itself. What is checked is in the Python file with the same name."""

    slug: Slug  # ticks are stored under this, so do not change it once people have started
    title: _text(1, 80)
    level: Literal["beginner", "intermediate", "advanced"] = "beginner"
    brief: _text(1, 500)
    task: _text(1, 700)  # which function to write, what it gets and what it gives back
    goals: list[_text(1, 200)] = Field(min_length=1, max_length=6)  # in the order of lab.goal(0, ...), lab.goal(1, ...)
    hints: list[_text(1, 400)] = Field(default_factory=list, max_length=5)
    helps: list[Url] = Field(default_factory=list, max_length=6)  # tutorials, from any path
    starter: str = Field(min_length=1, max_length=3000)  # the code that learners start from


class Video(Strict):
    id: Annotated[str, StringConstraints(pattern=r"^[\w-]{11}$")]
    title: str
    seconds: int = 0
    embed: bool = True  # False: its owner only lets it play on YouTube


class Playlist(Strict):
    """The videos of a YouTube playlist, saved in content/playlists/ by links.save_playlist."""

    videos: list[Video]


Password = Annotated[str, StringConstraints(min_length=8, max_length=200)]


class RegisterIn(Strict):
    username: Annotated[str, StringConstraints(pattern=r"^[A-Za-z0-9_-]{3,24}$")]
    password: Password
    display_name: _text(0, 60) = ""


class LoginIn(Strict):
    username: str = Field(max_length=64)
    password: str = Field(max_length=200)


class NameIn(Strict):
    display_name: _text(1, 60)


class PasswordIn(Strict):
    current: str = Field(default="", max_length=200)  # empty: they only signed in with Google until now
    password: Password


class ResetIn(Strict):
    token: _text(1, 100)
    password: Password


class ProgressIn(Strict):
    """Addresses of tutorials and videos, and keys such as project:drones/square and challenge:shortest-way-out."""

    done: list[_text(1, 500)] = Field(default_factory=list, max_length=5000)
    undone: list[_text(1, 500)] = Field(default_factory=list, max_length=5000)


class HelpedIn(Strict):
    url: _text(1, 500)
    on: bool


class BuildIn(Strict):
    """Something a member built, by its address on Instructables, GitHub or another site in showcase.py."""

    url: _text(1, 500)
    title: _text(0, 200) = ""  # empty: the title of the page
    project: _text(0, 150) = ""
    note: _text(0, 300) = ""


class AnswerIn(Strict):
    body: _text(2, 2000)


class QuestionIn(AnswerIn):
    project: _text(1, 150)


Pace = Literal[0, 7, 14]  # days for each stage; 0 is no plan


class GroupIn(Strict):
    name: _text(1, 60)
    path: Slug
    pace: Pace = 7
    open: bool = True


class GroupChange(Strict):
    name: _text(1, 60)
    pace: Pace
    open: bool
    stage: int = Field(ge=0, le=100)  # where the group is now, counted from 0


# ---------------------------------------------------------------- tutorials written by members


class TextPart(Strict):
    type: Literal["text"]
    text: str = Field(max_length=6000)  # paragraphs, "- " lists, **bold**, `code` and links; see frontend/src/Lesson.tsx


class PicturePart(Strict):
    type: Literal["picture"]
    file: Annotated[str, StringConstraints(pattern=f"^{PICTURE}$")]
    caption: _text(0, 200) = ""


class CodePart(Strict):
    type: Literal["code"]
    text: str = Field(max_length=12000)
    file: _text(0, 60) = ""  # its name, such as blink.ino


class VideoPart(Strict):
    type: Literal["video"]
    id: Annotated[str, StringConstraints(pattern=r"^([\w-]{11})?$")] = ""  # on YouTube


class Step(Strict):
    title: _text(0, 100) = ""
    parts: list[Annotated[TextPart | PicturePart | CodePart | VideoPart, Field(discriminator="type")]] = Field(default_factory=list, max_length=20)


class LessonText(Strict):
    """A tutorial by a member. A draft may be half empty: api/lessons.py says what it needs before it is sent."""

    title: _text(0, 120) = ""
    note: _text(0, 300) = ""  # one sentence, shown under the title
    path: Slug | Literal[""] = ""  # where it belongs. The instructor who publishes it has the last word.
    stage: int = Field(0, ge=0, le=100)
    level: Literal["beginner", "intermediate", "advanced"] = "beginner"
    length: _text(0, 40) = ""
    tools: list[_text(1, 30)] = Field(default_factory=list, max_length=8)
    steps: list[Step] = Field(default_factory=list, max_length=30)

    @model_validator(mode="after")
    def _not_a_novel(self) -> LessonText:
        if sum(len(p.text) for s in self.steps for p in s.parts if p.type in ("text", "code")) > 200_000:
            raise ValueError("That is a whole book. Split it into two tutorials.")
        return self


class LessonStart(Strict):
    path: Slug | Literal[""] = ""


class LessonIn(Strict):
    version: int  # the one that was changed, so that two open windows cannot overwrite each other
    draft: LessonText


class VersionIn(Strict):
    version: int


class PublishIn(VersionIn):
    path: Slug | Literal[""] = ""  # not needed if it is in a path already
    stage: int = Field(0, ge=0, le=100)


class ReturnIn(VersionIn):
    remark: _text(3, 1000)


class CountIn(Strict):
    """What a browser saw for the first time today, such as path:drones. See api/visits.py."""

    what: list[_text(1, 520)] = Field(max_length=50)


class SuggestionIn(Strict):
    """From a visitor: a tutorial worth adding, or a problem with one that is on the site."""

    kind: Literal["tutorial", "problem"]
    url: Url
    note: _text(0, 500) = ""
    path: _text(0, 64) = ""  # where it belongs, if they know


class DismissIn(Strict):
    kind: Literal["tutorial", "problem"]
    url: _text(1, 500)


class PersonIn(Strict):
    role: Literal["student", "instructor", "admin"] | None = None
    is_active: bool | None = None
