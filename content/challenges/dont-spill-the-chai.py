from math import sqrt
from random import Random

DT = 0.005


def shortest(distance, top, hard):
    return 2 * sqrt(distance / hard) if distance < top * top / hard else distance / top + top / hard


def trip(code, distance, top, hard):
    """What is wrong with a trip, for each of the four goals; None where it is fine."""
    best = shortest(distance, top, hard)
    ask = lambda t: code.number("position", t, distance, top, hard)  # noqa: E731
    place = [ask(n * DT) for n in range(int(best * 1.4 / DT) + 40)]
    speed = [(b - a) / DT for a, b in zip([place[0]] + place, place)]
    force = [(b - a) / DT for a, b in zip([0.0] + speed, speed)]
    wrong = [None] * 4
    if abs(place[0]) > 1e-6:
        wrong[0] = f"At t = 0 the tray was already at {place[0]:.3f} m."
    elif abs(ask(best * 3 + 5) - distance) > 1e-6:
        wrong[0] = f"Long after the trip it should be at {distance:.2f} m, but it was at {ask(best * 3 + 5):.3f} m."
    fastest = max(range(len(speed)), key=lambda n: abs(speed[n]))
    if abs(speed[fastest]) > top * 1.01:
        wrong[1] = f"After {fastest * DT:.2f} s it did {abs(speed[fastest]):.2f} m/s, and {top:.2f} is allowed."
    hardest = max(range(len(force)), key=lambda n: abs(force[n]))
    if abs(force[hardest]) > hard * 1.03:
        wrong[2] = f"After {hardest * DT:.2f} s it changed speed at {abs(force[hardest]):.1f} m/s², and {hard:.1f} is allowed. That's chai on the floor."
    late = [n for n, x in enumerate(place) if abs(x - distance) > 0.0002]
    took = (late[-1] + 1) * DT if late else 0
    if took > best * 1.02 + DT:
        wrong[3] = f"The trip of {distance:.2f} m can be done in {best:.2f} s, and you took " + (f"{took:.2f} s." if took < len(place) * DT - 0.01 else "longer than that.")
    return wrong, place, force


def glass(x, y, tilt, full):
    w, h, up = 0.028, 0.07, 0.045 if full else 0.004
    rise = max(-0.022, min(0.022, tilt * 0.022))
    return [["fill", "orange", x - w * 0.85, y, x + w * 0.85, y, x + w, y + up - rise, x - w, y + up + rise],
            ["line", "white", 3, x - w * 1.15, y + h, x - w * 0.8, y, x + w * 0.8, y, x + w * 1.15, y + h]]


def play(show, place, force, distance, hard):
    show.still(["line", "faint", 5, 0.02, 0.1, 1.78, 0.1], ["line", "white", 5, 0.3 + distance, 0.03, 0.3 + distance, 0.1], ["line", "white", 5, 0.3, 0.03, 0.3, 0.1])
    spilled = None
    for n in range(0, len(place), 8):
        x = 0.3 + max(-0.2, min(place[n], 1.4))
        worst = max(force[n:n + 8], key=abs)
        if abs(worst) > hard * 1.03 and spilled is None:
            spilled = (n, x, 1 if worst > 0 else -1)
        shapes = [["line", "white", 9, x - 0.16, 0.2, x + 0.16, 0.2], ["box", "ink", x - 0.1, 0.115, 0.2, 0.07], ["dot", "white", x + 0.055, 0.15, 0.022], ["dot", "ink", x + 0.062, 0.15, 0.011]]
        for k in (-0.11, 0, 0.11):
            shapes += glass(x + k, 0.215, worst / hard if spilled is None else 0, spilled is None)
        if spilled:
            s = (n - spilled[0]) * DT
            for k in range(9):
                shapes.append(["dot", "orange", spilled[1] + (k - 4) * 0.035 - spilled[2] * s * (0.15 + 0.05 * (k % 3)), max(0.105, 0.3 + s * (0.5 + 0.12 * (k % 4)) - 4.9 * s * s), 0.012])
        show.frame(*shapes)


def judge(code, lab):
    wrong = [None] * 4
    for name, distance, top, hard in [("A long trip", 1.2, 0.5, 0.8), ("A short hop", 0.2, 0.5, 0.8)]:
        show = lab.round(name, [0, 0, 1.8, 0.62], 25)
        problems, place, force = trip(code, distance, top, hard)
        play(show, place, force, distance, hard)
        wrong = [a or b for a, b in zip(wrong, problems)]
    some = Random(9)
    for _ in range(12):
        problems, *_ = trip(code, some.uniform(0.05, 1.4), some.uniform(0.2, 0.9), some.uniform(0.5, 2.5))
        wrong = [a or b for a, b in zip(wrong, problems)]
    fine = ["Parked to the millimetre.", "No speeding ticket.", "Not a drop on the floor.", "It can't be done faster. The night shift salutes you."]
    for n in range(4):
        lab.goal(n, wrong[n] is None, wrong[n] or fine[n])
