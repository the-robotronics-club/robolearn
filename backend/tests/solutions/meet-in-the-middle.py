from math import hypot


def move(me, others):
    vx = vy = 0
    for x, y in others:
        dx, dy = x - me[0], y - me[1]
        far = hypot(dx, dy)
        vx += dx / len(others)
        vy += dy / len(others)
        if far < 0.9:
            push = 0.9 * (1 / far - 1 / 0.9)
            vx -= push * dx / far
            vy -= push * dy / far
    return vx, vy
