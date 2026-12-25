"""Tries a learner's code on a challenge. It runs in the learner's own browser, and in our tests.

A check, content/challenges/<slug>.py, has one function: judge(code, lab). It calls the learner's functions through
code, records what happened as rounds to replay, and says for each goal whether it was reached.
"""

import contextlib
import json
import math
import traceback

FILE = "your code"
MOST_PRINTED = 4000  # characters


class Oops(Exception):
    """A mistake in the learner's code, in words that help."""


def _shown(value):
    text = repr(value)
    return text if len(text) <= 60 else text[:57] + "..."


class Code:
    """The learner's code. Whatever its functions give back is checked before a simulation uses it."""

    def __init__(self, source):
        self.space = {"__name__": "your_code"}
        exec(compile(source, FILE, "exec"), self.space)

    def call(self, name, *args):
        function = self.space.get(name)
        if not callable(function):
            raise Oops(f"There is no function called {name}() any more. The robot needs it, so please bring it back.")
        return function(*args)

    def number(self, name, *args):
        return self._number(self.call(name, *args), f"{name}()")

    def numbers(self, name, count, *args, or_none=False):
        value = self.call(name, *args)
        if value is None and or_none:
            return None
        try:
            values = tuple(value)
        except TypeError:
            values = ()
        if len(values) != count or isinstance(value, (str, dict, set)):
            missing = " Is a return missing?" if value is None else ""
            raise Oops(f"{name}() should give back {count} numbers, but it gave back {_shown(value)}.{missing}")
        return tuple(self._number(v, f"Each number from {name}()") for v in values)

    @staticmethod
    def _number(value, what):
        if value is None:
            raise Oops(f"{what} should be a number, but it was None. Is a return missing?")
        if isinstance(value, bool) or not isinstance(value, (int, float)):
            raise Oops(f"{what} should be a number, but it was {_shown(value)}.")
        if not math.isfinite(value):
            raise Oops(f"{what} should be a normal number, but it was {value}. Is something being divided by almost zero, or growing without end?")
        return float(value)


class Round:
    """One try, to be replayed. A shape is a list: its kind, then what Replay.tsx needs to draw it, in metres with y up."""

    def __init__(self, name, view, fps):
        self.data = {"name": name, "view": view, "fps": fps, "still": [], "frames": []}

    def still(self, *shapes):
        self.data["still"] += shapes

    def trail(self, kind, style, width, points):
        """Points that appear one after the other during the replay. The list may still grow after this call."""
        self.data["still"].append(["trail", kind, style, width, points])

    def frame(self, *shapes):
        self.data["frames"].append(shapes)


class Lab:
    def __init__(self, goals, tell):
        self.goals = [None] * goals
        self.rounds = []
        self._tell = tell

    def round(self, name, view, fps=25):
        self.rounds.append(Round(name, view, fps))
        return self.rounds[-1]

    def goal(self, at, ok, said):
        """Goal number `at` was reached or not, seen in the latest round."""
        self.goals[at] = {"ok": bool(ok), "said": said, "round": len(self.rounds) - 1}
        if self._tell:
            self._tell(json.dumps(self.goals))


class _Printed:
    def __init__(self):
        self.text = ""

    def write(self, text):
        if len(self.text) < MOST_PRINTED:
            self.text += text
            if len(self.text) >= MOST_PRINTED:
                self.text = self.text[:MOST_PRINTED] + "\n... and so on"
        return len(text)

    def flush(self):
        pass


def _slim(value):
    if isinstance(value, float):
        return round(value, 4)
    if isinstance(value, (list, tuple)):
        return [_slim(v) for v in value]
    if isinstance(value, dict):
        return {k: _slim(v) for k, v in value.items()}
    return value


def _explain(problem, source):
    """(what went wrong, the line it happened on or None)."""
    if isinstance(problem, SyntaxError) and problem.filename == FILE:
        return f"Python can't read line {problem.lineno}: {problem.msg}.", problem.lineno
    lines = [f.lineno for f in traceback.extract_tb(problem.__traceback__) if f.filename == FILE]
    line = lines[-1] if lines else None
    if isinstance(problem, Oops):
        return str(problem), None
    if line is None:
        raise problem  # our own mistake, not theirs
    if isinstance(problem, RecursionError):
        return f"Line {line}: the function kept calling itself and never stopped.", line
    written = source.splitlines()[line - 1].strip() if line <= len(source.splitlines()) else ""
    return f"Line {line}, “{written}”: {type(problem).__name__}: {problem}", line


def run(source, check, goals, tell=None):
    """Everything that happened, as JSON."""
    lab, printed, error, line = Lab(goals, tell), _Printed(), "", None
    space = {"__name__": "check", "Oops": Oops}
    exec(compile(check, "check", "exec"), space)
    with contextlib.redirect_stdout(printed), contextlib.redirect_stderr(printed):
        try:
            space["judge"](Code(source), lab)
        except (Exception, SystemExit) as problem:
            error, line = _explain(problem, source)
    rounds = [r.data for r in lab.rounds if r.data["frames"]]
    return json.dumps(_slim({"goals": lab.goals, "rounds": rounds, "error": error, "line": line, "printed": printed.text}))
