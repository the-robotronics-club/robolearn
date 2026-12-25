from math import cos, hypot, pi, sin
from random import Random

UPPER, FORE = 0.4, 0.3
MUGS = [(0.5, 0.2), (0.3, 0.45), (-0.35, 0.3), (-0.6, 0.06), (0.16, 0.06)]
AWAY = [(0.62, 0.5), (0.03, 0.05)]


def joints(shoulder, elbow):
    ex, ey = UPPER * cos(shoulder), UPPER * sin(shoulder)
    return ex, ey, ex + FORE * cos(shoulder + elbow), ey + FORE * sin(shoulder + elbow)


def near(angle, other):
    """The same angle, but without a full turn on the way from the other one."""
    return other + (angle - other + pi) % (2 * pi) - pi


def judge(code, lab):
    show = lab.round("Seven mugs", [-0.95, -0.12, 0.95, 0.86], 25)
    show.still(["line", "faint", 5, -0.95, 0, 0.95, 0])
    pose, missed, dipped, wrong = (2.0, -1.2), "", "", ""
    for x, y in MUGS + AWAY:
        said = code.numbers("reach", 2, x, y, or_none=True)
        text, there = "", said is not None
        if (x, y) in AWAY:
            place = "far away" if x > 0.5 else "close"
            text = f"Too {place}, and you know it" if not there else f"This mug is too {place}"
            if there and not wrong:
                wrong = f"The mug at ({x}, {y}) is out of reach, but you gave back two angles."
        elif not there:
            missed, text = missed or f"You gave back None for the mug at ({x}, {y}), but the arm can reach it.", "It can reach this one"
        goal = (near(said[0], pose[0]), near(said[1], pose[1])) if there else pose
        for k in range(34):
            s = min(1, k / 20)
            s = s * s * (3 - 2 * s)
            show.frame(["cup", x, y, 0.1], ["arm", 0, 0, *joints(*(a + (b - a) * s for a, b in zip(pose, goal)))], *([["text", "white", 0, 0.8, text]] if text else []))
        pose = goal
        if there and (x, y) in MUGS:
            _, ey, hx, hy = joints(*said)
            off = hypot(hx - x, hy - y)
            if off > 0.001:
                missed = missed or f"For the mug at ({x}, {y}), the hand ended up {off * 100:.1f} cm away from it."
            if ey < -1e-6:
                dipped = dipped or f"For the mug at ({x}, {y}), the elbow was {-ey * 100:.0f} cm below the table."
    some, tried = Random(5), 0
    while tried < 150:
        x, y = some.uniform(-0.75, 0.75), some.uniform(0, 0.75)
        far = hypot(x, y)
        if abs(far - 0.7) < 0.002 or abs(far - 0.1) < 0.002:
            continue
        tried += 1
        said = code.numbers("reach", 2, x, y, or_none=True)
        if not 0.1 < far < 0.7:
            wrong = wrong or (f"The mug at ({x:.2f}, {y:.2f}) is out of reach, but you gave back two angles." if said else "")
        elif said is None:
            missed = missed or f"You gave back None for a mug at ({x:.2f}, {y:.2f}), but the arm can reach it."
        else:
            _, ey, hx, hy = joints(*said)
            if hypot(hx - x, hy - y) > 0.001:
                missed = missed or f"For a mug at ({x:.2f}, {y:.2f}), the hand ended up {hypot(hx - x, hy - y) * 100:.1f} cm away from it."
            if ey < -1e-6:
                dipped = dipped or f"For a mug at ({x:.2f}, {y:.2f}), the elbow was {-ey * 100:.0f} cm below the table."
    lab.goal(0, not missed, missed or "Every one of them, and 150 more behind the curtain.")
    lab.goal(1, not dipped, dipped or "The table has no new holes.")
    lab.goal(2, not wrong, wrong or "You know your limits. That's rare.")
