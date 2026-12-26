"""Every challenge can be solved, and the usual mistakes are caught. The checks run here as they do in the browser."""

import importlib.util
import json
from pathlib import Path

import pytest

from robolearn import catalog

HERE = Path(__file__).resolve().parent
_spec = importlib.util.spec_from_file_location("harness", HERE.parents[1] / "frontend/src/lab/harness.py")
harness = importlib.util.module_from_spec(_spec)
_spec.loader.exec_module(harness)

ALL = [found for found, _ in catalog.challenges().values()]
SHAPES = {"line", "dots", "dot", "fill", "box", "text", "cross", "cup", "rover", "drone", "arm", "walker", "push", "burst", "face", "pixels", "trail"}


def attempt(slug, source):
    challenge, check = catalog.challenges()[slug]
    return json.loads(harness.run(source, check, len(challenge.goals)))


def solution(slug):
    return (HERE / "solutions" / f"{slug}.py").read_text()


def reached(result):
    return [bool(g and g["ok"]) for g in result["goals"]]


@pytest.mark.parametrize("challenge", ALL, ids=lambda c: c.slug)
def test_it_can_be_solved(challenge):
    result = attempt(challenge.slug, solution(challenge.slug))
    assert result["error"] == "" and all(reached(result)), result["goals"]
    assert len(json.dumps(result)) < 900_000
    for shown in result["rounds"]:
        shapes = shown["still"] + [s for f in shown["frames"] for s in f]
        assert {s[0] for s in shapes} <= SHAPES and len(shown["frames"]) > 1


@pytest.mark.parametrize("challenge", ALL, ids=lambda c: c.slug)
def test_the_starter_runs_but_does_not_win(challenge):
    result = attempt(challenge.slug, challenge.starter)
    assert result["error"] == "" and result["rounds"] and None not in result["goals"]
    assert not all(reached(result))


@pytest.mark.parametrize("challenge", ALL, ids=lambda c: c.slug)
def test_it_reads_well_and_belongs_somewhere(challenge):
    tutorials = {t.url for p in catalog.paths() for s in p.stages for t in s.tutorials}
    assert challenge.brief.endswith((".", "?")) and len(challenge.goals) >= 3 and challenge.hints
    assert not any(g.endswith(".") for g in challenge.goals)
    assert challenge.helps and set(challenge.helps) <= tutorials
    assert sum(s.challenge == challenge.slug for p in catalog.paths() for s in p.stages) == 1


def test_no_stage_asks_for_a_challenge_that_is_gone():
    assert {s.challenge for p in catalog.paths() for s in p.stages} - {""} <= set(catalog.challenges())


LONG_AVERAGE = """
def clean(reading, memory):
    last = memory.setdefault("last", [])
    last.append(reading if reading is not None else last[-1])
    del last[:-5]
    return sum(last) / len(last)
"""
SLOW_MEDIAN = solution("one-in-ten-lies").replace("[:-5]", "[:-41]")
NO_INTEGRAL = "def thrust(height, speed, target, memory):\n    return 9.81 + 6 * (target - height) - 5 * speed\n"
GREEDY_INTEGRAL = solution("hold-your-height").replace("< 1:", "< 100:")
ONE_ELBOW = """
from math import acos, atan2, sin, cos
def reach(x, y):
    c = (x * x + y * y - 0.25) / 0.24
    if not -1 <= c <= 1:
        return None
    elbow = -acos(c)
    return atan2(y, x) - atan2(0.3 * sin(elbow), 0.4 + 0.3 * cos(elbow)), elbow
"""
DEPTH_FIRST = solution("shortest-way-out").replace("popleft", "pop")
SLOWPOKE = solution("dont-spill-the-chai").replace("sqrt(distance * acceleration))", "sqrt(distance * acceleration)) * 0.7")
NEVER_SHORT = solution("dont-spill-the-chai").replace("min(top_speed, sqrt(distance * acceleration))", "top_speed")
NO_PUSH = solution("meet-in-the-middle").replace("far < 0.9", "far < 0")
ONLY_PUSH = solution("meet-in-the-middle").replace("+= dx / len(others)", "+= 0").replace("+= dy / len(others)", "+= 0")
SAME_FOR_ALL = "def foot(position, speed, height):\n    return position + 0.3 * speed\n"
MIXED_SIGNS = solution("where-is-the-cup").replace("- left * sin", "+ left * sin")
AVERAGE_SPOT = solution("find-the-orange-ball").replace("sorted(columns)[len(columns) // 2], sorted(rows)[len(rows) // 2]", "sum(columns) / len(columns), sum(rows) / len(rows)")
ANY_RED = "def find_ball(picture):\n    x = [(c, r) for r, line in enumerate(picture) for c, (a, g, b) in enumerate(line) if a > 1.4 * g]\n    return x[len(x) // 2]\n"
NO_MEMORY = solution("stay-on-the-line").replace("elif memory", "elif 0 and memory").replace("0.12 *", "0.03 *")
ONE_SPEED = solution("six-wheels-one-circle").replace("return angle, fast", "return angle, speed")
NEVER_BACKWARDS = solution("six-wheels-one-circle").replace("-fast", "fast")
CRAWLER = solution("stay-on-the-line").replace("0.32", "0.12")


@pytest.mark.parametrize(("slug", "source", "missed"), [
    ("where-is-the-cup", MIXED_SIGNS, {1, 2}),
    ("one-in-ten-lies", LONG_AVERAGE, {0}),
    ("one-in-ten-lies", SLOW_MEDIAN, {1}),
    ("hold-your-height", NO_INTEGRAL, {2}),
    ("hold-your-height", GREEDY_INTEGRAL, {1}),
    ("stay-on-the-line", NO_MEMORY, {0, 1, 2}),
    ("stay-on-the-line", CRAWLER, {2}),
    ("reach-for-the-mug", ONE_ELBOW, {1}),
    ("find-the-orange-ball", AVERAGE_SPOT, {2}),
    ("find-the-orange-ball", ANY_RED, {3}),
    ("shortest-way-out", DEPTH_FIRST, {1}),
    ("one-step-to-safety", SAME_FOR_ALL, {2, 3}),
    ("dont-spill-the-chai", SLOWPOKE, {3}),
    ("dont-spill-the-chai", NEVER_SHORT, {2}),
    ("six-wheels-one-circle", ONE_SPEED, {0, 1, 2, 3}),
    ("six-wheels-one-circle", NEVER_BACKWARDS, {2, 3}),
    ("meet-in-the-middle", NO_PUSH, {1}),
    ("meet-in-the-middle", ONLY_PUSH, {0, 2}),
])
def test_a_usual_mistake_is_caught(slug, source, missed):
    result = attempt(slug, source)
    assert result["error"] == ""
    assert missed <= {n for n, ok in enumerate(reached(result)) if not ok}, result["goals"]


CUP = "def to_map(robot_x, robot_y, heading, ahead, left):\n"


@pytest.mark.parametrize(("source", "words", "line"), [
    (CUP + "    x = 1\n", "None. Is a return missing?", None),
    (CUP + "    return 1\n", "should give back 2 numbers", None),
    (CUP + "    return '12'\n", "should give back 2 numbers", None),
    (CUP + "    return 1, 'far'\n", "should be a number", None),
    (CUP + "    return 1, float('nan')\n", "a normal number", None),
    (CUP + "    return 1 / heading, 0\n", "ZeroDivisionError", 2),
    (CUP + "    return to_map(0, 0, 0, 0, 0)\n", "kept calling itself", 2),
    (CUP + "    return 1 +\n", "can't read line 2", 2),
    ("x = 1\n", "no function called to_map()", None),
    ("import sys\nsys.exit()\n", "SystemExit", 2),
])
def test_mistakes_are_explained(source, words, line):
    result = attempt("where-is-the-cup", source)
    assert words in result["error"] and result["line"] == line
    assert not all(reached(result))


def test_what_the_code_prints_is_shown_but_not_without_end():
    result = attempt("where-is-the-cup", solution("where-is-the-cup").replace("    return", "    print('cup at', x)\n    return"))
    assert result["printed"].startswith("cup at 5") and all(reached(result))
    assert attempt("where-is-the-cup", "while True:\n    print('help')\n    if len(str(1)) > 1: break\n    x = globals().setdefault('n', []); x.append(1)\n    if len(x) > 9000: break\n")["printed"].endswith("and so on")


def test_what_happened_before_a_crash_is_kept():
    result = attempt("hold-your-height", "def thrust(height, speed, target, memory):\n    return 15 if height < 3 else [][1]\n")
    assert "IndexError" in result["error"] and result["line"] == 2
    assert len(result["rounds"]) == 1 and result["goals"] == [None] * 3
