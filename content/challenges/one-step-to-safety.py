from math import sqrt
from random import Random

G, DT, SWING, HALF, REACH = 9.81, 0.01, 0.2, 0.05, 0.75


def shove(code, speed, height, show=None):
    """(did it stay up, what happened)"""
    x, v, foot, old, wide, fell = 0.0, speed, 0.0, 0.0, 1 / sqrt(height / G), 0
    side, landed = 1 if speed > 0 else -1, None
    for n in range(int(4.5 / DT)):
        t = n * DT
        if t >= SWING and landed is None:
            asked = code.number("foot", x, v, height)
            landed = foot = max(x - REACH, min(x + REACH, asked))
        aim = x + v / wide  # the ankle moves the pressure under the foot to where it is needed
        under = max(foot - HALF, min(foot + HALF, aim)) if landed is not None else foot
        if not fell:
            v += (x - under) * wide * wide * DT
            x += v * DT
            if abs(x - foot) > 0.62 * height:
                fell = n
        if show and n % 4 == 0:
            drop = max(0.12, height - (0.0 if not fell else ((n - fell) * DT) ** 2 * 7))
            swinging = old + (x + side * 0.12 - old) * min(1, t / SWING) if landed is None else foot
            push = [["push", 0 - side * 0.33, height + 0.05, side, 0.5]] if t < 0.24 else []
            show.frame(*push, ["walker", x + (side * 0.25 * min(1, (n - fell) * DT * 3) if fell else 0), drop, old, swinging, side, bool(fell)],
                       *([["text", "white", 0, 2.25, "Still standing" if not fell else "Ouch"]] if t > 2.2 or fell else []))
        if fell and (n - fell) * DT > 0.9:
            break
    if fell:
        good = landed is not None and abs(landed - asked) < 1e-9
        spot = "" if landed is None else (f" You put the foot {abs(landed - old):.2f} m from the old one." if good else " Your step was longer than its leg, so it landed too early.")
        return False, f"It fell over after {fell * DT:.1f} seconds.{spot}"
    return abs(v) < 0.05, "It took one step and stood there as if nothing had happened." if abs(v) < 0.05 else "It is still swaying."


def judge(code, lab):
    for n, (name, speed, height) in enumerate([("A gentle shove", 0.5, 0.9), ("A rude shove", -1.1, 0.9), ("A tall robot", 1.0, 1.8)]):
        show = lab.round(name, [-2.2, -0.2, 2.2, 2.5], 25)
        show.still(["line", "faint", 5, -2.2, 0, 2.2, 0])
        lab.goal(n, *shove(code, speed, height, show))
    some = Random(6)
    for n in range(40):
        height = some.uniform(0.7, 2.0)
        speed = some.choice([-1, 1]) * some.uniform(0.18, 0.3) * sqrt(G / height)
        ok, said = shove(code, speed, height)
        if not ok:
            lab.goal(3, False, f"Number {n + 1} is {height:.1f} m tall and was shoved to {speed:.1f} m/s. {said}")
            return
    lab.goal(3, True, "All 40 of them are still standing, and slightly offended.")
