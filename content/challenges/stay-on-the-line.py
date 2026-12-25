from math import atan2, cos, hypot, sin

DT, WHEELS, LOOK, LIMIT = 0.02, 0.12, 0.08, 30.0
POINTS = [(0.45, 0.3), (1.2, 0.25), (1.75, 0.4), (2.05, 0.75), (2.45, 0.6), (2.6, 0.3), (3.0, 0.3), (3.15, 0.75), (2.9, 1.25), (2.3, 1.35),
          (1.75, 1.2), (1.4, 0.8), (1.05, 0.85), (1.0, 1.25), (0.6, 1.4), (0.25, 1.1), (0.2, 0.6)]


def smooth(points, each=30):
    """A closed curve through the points."""
    out, n = [], len(points)
    for i in range(n):
        a, b, c, d = (points[(i + k) % n] for k in (-1, 0, 1, 2))
        for s in range(each):
            t = s / each
            out.append(tuple(0.5 * (2 * q + (r - p) * t + (2 * p - 5 * q + 4 * r - s_) * t * t + (3 * q - p - 3 * r + s_) * t ** 3) for p, q, r, s_ in zip(a, b, c, d)))
    return out


def nearest(track, at, x, y, reach):
    """(distance to the track, index of its nearest point), looking only around index at."""
    n = len(track)
    return min((hypot(track[i % n][0] - x, track[i % n][1] - y), i) for i in range(at - reach, at + reach + 1))


def drive(code, show, track):
    n = len(track)
    flat = [v for p in track + track[:1] for v in p]
    show.still(["line", "ink", 11, *flat], ["line", "yellow", 5, track[0][0], track[0][1] - 0.07, track[0][0], track[0][1] + 0.07])
    x, y = track[0]
    heading, at, memory, trail = atan2(track[2][1] - y, track[2][0] - x), 0, {}, []
    show.trail("line", "trail", 3, trail)
    for step in range(int(45 / DT)):
        sensors = []
        for side in (0.04, 0.02, 0, -0.02, -0.04):
            sx, sy = x + LOOK * cos(heading) - side * sin(heading), y + LOOK * sin(heading) + side * cos(heading)
            sensors.append(round(max(0.0, min(1.0, (0.022 - nearest(track, at + 8, sx, sy, 16)[0]) / 0.014)), 3))
        left, right = (max(-0.5, min(0.5, v)) for v in code.numbers("steer", 2, list(sensors), memory))
        heading += (right - left) / WHEELS * DT
        x += (left + right) / 2 * cos(heading) * DT
        y += (left + right) / 2 * sin(heading) * DT
        off, at = nearest(track, at, x, y, 14)
        if step % 5 == 0:
            trail += [x, y]
            eyes = [["dot", "yellow" if v > 0.5 else "soft", x + LOOK * cos(heading) - s * sin(heading), y + LOOK * sin(heading) + s * cos(heading), 0.011] for v, s in zip(sensors, (0.04, 0.02, 0, -0.02, -0.04))]
            show.frame(["rover", x, y, heading, 0.17], *eyes)
        if off > 0.12:
            return False, step * DT, f"It lost the line after {step * DT:.1f} seconds, {100 * max(0, at) / n:.0f}% of the way round."
        if at >= n:
            return True, step * DT, f"Round in {step * DT:.1f} seconds."
    return False, 45, f"After 45 seconds it had only done {100 * max(0, at) / n:.0f}% of the lap."


def judge(code, lab):
    track = smooth(POINTS)
    view = [0, 0, 3.4, 1.65]
    there, first, story = drive(code, lab.round("One way", view, 22), track)
    lab.goal(0, there, story)
    back, second, story = drive(code, lab.round("The other way", view, 22), track[:1] + track[:0:-1])
    lab.goal(1, back, story)
    slowest = max(first, second)
    lab.goal(2, there and back and slowest < LIMIT, f"The slower lap took {slowest:.1f} seconds." if there and back else "It has to finish both laps first.")
