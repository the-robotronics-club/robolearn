from math import atan2, cos, degrees, hypot, pi, sin
from random import Random

DT = 0.04


def drive(code, wheels, radius, speed):
    """How the rover really moves, and how much each wheel is dragged over the ground."""
    asked = [code.numbers("wheel", 2, x, y, radius, speed) for x, y in wheels]
    roll = [(v * cos(a), v * sin(a)) for a, v in asked]
    n, far = len(wheels), sum(x * x + y * y for x, y in wheels)
    mx, my = sum(x for x, _ in wheels) / n, sum(y for _, y in wheels) / n
    vx, vy = sum(r[0] for r in roll) / n, sum(r[1] for r in roll) / n
    # The one movement of a stiff body that suits all six wheels best
    turn = (sum(x * r[1] - y * r[0] for (x, y), r in zip(wheels, roll)) - n * (mx * vy - my * vx)) / (far - n * (mx * mx + my * my))
    vx, vy = vx + turn * my, vy - turn * mx
    drag = [hypot(vx - turn * y - r[0], vy + turn * x - r[1]) for (x, y), r in zip(wheels, roll)]
    return asked, (vx, vy, turn), drag


def verdict(wheels, radius, speed, asked, moves, drag):
    """What is wrong, or None."""
    steep = max(asked, key=lambda w: abs(w[0]))
    if abs(steep[0]) > pi / 2 + 1e-6:
        return f"One wheel was asked to turn to {degrees(steep[0]):.0f} degrees, and the motor stops at 90."
    worst = max(range(len(wheels)), key=lambda n: drag[n])
    if drag[worst] > 0.02 * speed:
        x, y = wheels[worst]
        return f"The wheel at x = {x:.2f}, y = {y:.2f} is dragged over the ground at {drag[worst] * 100:.0f} cm/s."
    vx, vy, turn = moves
    if abs(vx - speed) > 0.02 * speed or abs(vy) > 0.02 * speed:
        return f"The wheels agree with each other, but the middle of the rover does {hypot(vx, vy):.2f} m/s instead of {speed:.2f}."
    if abs(turn - speed / radius) > 0.02 * abs(speed / radius):
        return "The wheels agree with each other, but on another circle." if abs(turn) > 1e-6 else "The rover went straight on. The rocks were not impressed."
    return None


def picture(wheels, asked, drag, speed, x, y, h):
    """The rover from above."""
    at = lambda a, b: (x + a * cos(h) - b * sin(h), y + a * sin(h) + b * cos(h))  # noqa: E731
    long, wide = max(a for a, _ in wheels), max(b for _, b in wheels)
    body = [at(a * long * 0.92, b * wide * 0.62) for a, b in ((1, 1), (1, -1), (-1, -1), (-1, 1))]
    shapes = [["line", "faint", 5, *at(a, b), *at(a, b * 0.5)] for a, b in wheels]
    shapes.append(["fill", "white", *[c for p in body for c in p]])
    for (a, b), (angle, _), d in zip(wheels, asked, drag):
        px, py = at(a, b)
        cx, cy = 0.1 * cos(h + angle), 0.1 * sin(h + angle)
        shapes.append(["line", "orange" if d > 0.02 * speed else "white", 13, px - cx, py - cy, px + cx, py + cy])
    return shapes + [["dot", "ink", *at(long * 0.5, 0), 0.075], ["dot", "white", *at(long * 0.56, 0.02), 0.032]]


def judge(code, lab):
    wheels = [(x, y) for x in (0.45, 0.05, -0.45) for y in (0.35, -0.35)]
    for n, (name, radius, view) in enumerate([("A wide bend to the left", 1.6, [-2.4, -0.8, 2.4, 3.6]), ("A bend to the right", -1.0, [-2.2, -2.6, 2.2, 1.0]), ("Almost on the spot", 0.15, [-1.6, -1.1, 1.6, 1.4])]):
        speed = 0.5 if n < 2 else 0.15
        asked, moves, drag = drive(code, wheels, radius, speed)
        show = lab.round(name, view, 25)
        ring = [(radius * sin(k * pi / 36), radius - radius * cos(k * pi / 36)) for k in range(73)]
        show.still(*[["line", "faint", 4, *ring[k], *ring[k + 1]] for k in range(0, 72, 2)], ["cross", "faint", 0, radius, 0.05])
        x = y = h = 0.0
        for k in range(int(min(2 * pi * abs(radius) / speed, 12) / DT)):
            if k % 2 == 0:
                show.frame(*picture(wheels, asked, drag, speed, x, y, h))
            mid = h + moves[2] * DT / 2
            x, y, h = x + (moves[0] * cos(mid) - moves[1] * sin(mid)) * DT, y + (moves[0] * sin(mid) + moves[1] * cos(mid)) * DT, h + moves[2] * DT
        wrong = verdict(wheels, radius, speed, asked, moves, drag)
        lab.goal(n, wrong is None, wrong or ["Six wheels, one opinion.", "Right turns work too. Not every rover can say that.", "The inner wheels rolled backwards, and nobody had to push."][n])
    some = Random(4)
    for n in range(40):
        long, wide = some.uniform(0.2, 0.7), some.uniform(0.15, 0.6)
        other = [(x, y) for x in (long, some.uniform(-0.3, 0.3) * long, -long) for y in (wide, -wide)]
        radius, speed = some.choice([-1, 1]) * some.uniform(0.1, 4), some.uniform(0.1, 1)
        wrong = verdict(other, radius, speed, *drive(code, other, radius, speed))
        if wrong:
            lab.goal(3, False, f"Rover {n + 1} is {2 * long:.1f} m long and {2 * wide:.1f} m wide, on a circle of {abs(radius):.2f} m to the {'left' if radius > 0 else 'right'}. {wrong}")
            return
    lab.goal(3, True, "All 40 went round without leaving a skid mark.")
