from math import hypot
from random import Random

WIDE, HIGH = 64, 48


def picture(seed, ball=None, shade=None, dust=0, shirt=None):
    some, rows = Random(seed), []
    for y in range(HIGH):
        row = []
        for x in range(WIDE):
            colour = (58 + 18 * ((x // 3 + y // 2) % 2), 128 + 14 * ((x + y) % 3), 52)
            if ball and hypot(x - ball[0], y - ball[1]) <= ball[2]:
                bright = 1 - 0.035 * hypot(x - ball[0] + 2, y - ball[1] + 2)
                colour = (246 * bright, 126 * bright, 34 * bright)
            if shirt and shirt[0] <= x < shirt[2] and shirt[1] <= y < shirt[3]:
                colour = (214, 34, 52)
            light = 0.45 if shade is not None and x + y * 0.4 > shade else 1
            row.append(tuple(max(0, min(255, round(c * light + some.uniform(-5, 5)))) for c in colour))
        rows.append(row)
    while dust:
        x, y = some.randrange(2, 22), some.randrange(3, 45)
        if not ball or hypot(x - ball[0], y - ball[1]) > ball[2] + 3:
            rows[y][x] = (240, 122, 30)
            dust -= 1
    return rows


PICTURES = [
    ("On the grass", dict(seed=1, ball=(41, 19, 6))),
    ("Half in the shade", dict(seed=2, ball=(27, 28, 7), shade=38)),
    ("Orange dust", dict(seed=3, ball=(47, 30, 5.5), dust=22)),
    ("A red shirt", dict(seed=4, shirt=(24, 14, 38, 32), dust=9)),
]


def judge(code, lab):
    for n, (name, what) in enumerate(PICTURES):
        dots, ball = picture(**what), what.get("ball")
        show = lab.round(name, [0, 0, WIDE, HIGH], 25)
        show.still(["pixels", 0, 0, WIDE, HIGH, WIDE, "".join("%02x%02x%02x" % dot for row in dots for dot in row)])
        said = code.numbers("find_ball", 2, [list(row) for row in dots], or_none=True)
        spot = [["cross", "yellow", said[0] + 0.5, HIGH - said[1] - 0.5, 3]] if said else []
        for k in range(30):
            show.frame(*(spot if k > 8 else []))
        if ball is None:
            lab.goal(n, said is None, "Nobody got kicked today." if said is None else f"You pointed at column {said[0]:.0f}, row {said[1]:.0f}. That is a person in a red shirt.")
        elif said is None:
            lab.goal(n, False, f"You found no ball, but there is one at column {ball[0]}, row {ball[1]}.")
        else:
            off = hypot(said[0] - ball[0], said[1] - ball[1])
            lab.goal(n, off <= 2, f"You were {off:.1f} dots away from its middle.")
