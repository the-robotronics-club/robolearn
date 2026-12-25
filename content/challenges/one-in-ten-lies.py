from random import Random

RATE = 20  # readings a second
JUMPS = [(0, 120), (4, 60), (6.5, 150)]  # from this second on, this many cm
SILENT = (8.2, 8.7)


def truth(t):
    return [cm for start, cm in JUMPS if t >= start][-1]


def readings():
    some, lies, out = Random(11), [], []
    for n in range(10 * RATE):
        t = n / RATE
        lie = n >= 5 and sum(m > n - 5 for m in lies) < 2 and some.random() < 0.14
        if SILENT[0] <= t < SILENT[1]:
            out.append((t, None))
        elif lie:
            lies.append(n)
            out.append((t, some.choice([400, 400, 2, 380])))
        else:
            out.append((t, truth(t) + some.uniform(-1.5, 1.5)))
    return out


def judge(code, lab):
    show = lab.round("Ten seconds of gossip", [0, 0, 10.6, 5.3], 20)
    show.still(["line", "faint", 3, 0.3, 0.2, 10.4, 0.2], ["line", "faint", 3, 0.3, 0.2, 0.3, 5.1])
    show.still(*[["line", "soft", 12, 0.4 + a, 0.2 + cm / 40, 0.4 + b, 0.2 + cm / 40] for (a, cm), b in zip(JUMPS, (4, 6.5, 10))])
    show.still(["text", "white", 7.6, 4.75, "Yellow is you, the dots are the sensor"])
    memory, dots, line, before = {}, [], [], None
    show.trail("dots", "white", 0.05, dots)
    show.trail("line", "yellow", 4, line)
    worst, slow, silent = (0, 0, 0), [], ""
    for t, reading in readings():
        said = code.number("clean", reading, memory)
        real, since = truth(t), t - [start for start, _ in JUMPS if t >= start][-1]
        off = abs(said - real)
        if reading is None:
            if before is not None and abs(said - before) > 5 and not silent:
                silent = f"At {t:.1f} s there was no echo, and your answer went from {before:.0f} cm to {said:.0f} cm."
        elif t < 4 or since > 0.5:
            worst = max(worst, (off, t, said))
        if t >= 4 and since <= 0.5 + 1e-9:
            if since < 1e-9:
                slow.append(None)
            if off <= 5:
                slow[-1] = since if slow[-1] is None else slow[-1]
            elif since < 0.5 - 1e-9:
                slow[-1] = None
        before = said if reading is not None else before
        dots += [0.4 + t, 0.2 + min(reading, 200) / 40] if reading is not None else [-1, -1]
        line += [0.4 + t, 0.2 + max(-4, min(said, 210)) / 40]
        show.frame(["dot", "yellow", line[-2], line[-1], 0.1])
    off, t, said = worst
    lab.goal(0, off <= 5, f"You were never more than {off:.1f} cm off." if off <= 5 else f"At {t:.1f} s you said {said:.0f} cm, but it was {truth(t)} cm.")
    lab.goal(1, None not in slow, f"You noticed after {max(x or 0 for x in slow):.2f} s at the latest." if None not in slow else "Half a second after the distance changed, you still hadn't settled on the new one.")
    lab.goal(2, not silent, silent or "Silence doesn't confuse you.")
