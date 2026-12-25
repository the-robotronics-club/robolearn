from math import atan2, hypot, sin

DT, SEES, TIME = 0.1, 4.0, 25.0
SCATTERED = [(1.2, 1.3), (3.0, 5.6), (4.6, 2.4), (6.3, 6.1), (7.4, 1.0), (9.0, 4.2), (11.0, 5.9), (11.9, 2.6)]
QUEUE = [(1.0 + 1.72 * n, 3.5 + 1.1 * sin(n * 1.3)) for n in range(8)]


def meet(code, show, robots):
    robots, heading, closest, bump = [tuple(map(float, r)) for r in robots], [0.0] * len(robots), 99.0, None
    trails = [[x, y] for x, y in robots]
    for t in trails:
        show.trail("line", "trail", 2, t)
    for step in range(int(TIME / DT) + 1):
        for i, a in enumerate(robots):
            for b in robots[i + 1:]:
                gap = hypot(a[0] - b[0], a[1] - b[1])
                closest = min(closest, gap)
                if gap < 0.4 and bump is None:
                    bump = (step * DT, (a[0] + b[0]) / 2, (a[1] + b[1]) / 2)
        links = [["line", "soft", 2, *a, *b] for i, a in enumerate(robots) for b in robots[i + 1:] if hypot(a[0] - b[0], a[1] - b[1]) <= SEES]
        crash = [["burst", *bump[1:], 0.5]] if bump and step * DT - bump[0] < 1.5 else []
        show.frame(*links, *[["rover", *r, h, 0.5] for r, h in zip(robots, heading)], *crash)
        speeds = []
        for i, me in enumerate(robots):
            others = [r for j, r in enumerate(robots) if j != i and hypot(r[0] - me[0], r[1] - me[1]) <= SEES]
            vx, vy = code.numbers("move", 2, me, others)
            fast = hypot(vx, vy)
            speeds.append((vx / fast, vy / fast) if fast > 1 else (vx, vy))
            if fast > 0.15:
                heading[i] = atan2(vy, vx)
        robots = [(x + vx * DT, y + vy * DT) for (x, y), (vx, vy) in zip(robots, speeds)]
        if step % 2 == 0:
            for t, r in zip(trails, robots):
                t += r
    mx, my = sum(x for x, _ in robots) / len(robots), sum(y for _, y in robots) / len(robots)
    return max(hypot(x - mx, y - my) for x, y in robots), closest, bump


def judge(code, lab):
    view = [-0.6, 0, 14.4, 7.1]
    far, closest, bump = meet(code, lab.round("All over the place", view, 20), SCATTERED)
    lab.goal(0, far <= 1.5, f"At the end, the furthest one was {far:.1f} m from the middle.")
    far, closest2, bump2 = meet(code, lab.round("A long queue", view, 20), QUEUE)
    lab.goal(2, far <= 1.5, f"At the end, the furthest one was {far:.1f} m from the middle.")
    near, when = min((closest, bump), (closest2, bump2), key=lambda c: c[0])
    lab.goal(1, near >= 0.4, f"The closest two ever got was {near * 100:.0f} cm." + (f" It went wrong after {when[0]:.1f} seconds." if when else ""))
