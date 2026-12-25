DT, TIME, TARGET = 0.02, 16.0, 10.0


def fly(code, show, mass):
    show.still(["line", "faint", 4, 0, 0, 20, 0], ["line", "soft", 3, 0, TARGET, 20, TARGET], ["text", "white", 18.6, 10.45, "10 m"])
    height, speed, memory, track, log = 0.0, 0.0, {}, [], []
    show.trail("line", "trail", 4, track)
    for n in range(int(TIME / DT)):
        t = n * DT
        push = max(0.0, min(20.0, code.number("thrust", height, speed, TARGET, memory)))
        speed += (push / mass - 9.81) * DT
        height += speed * DT
        if height < 0:
            height, speed = 0.0, max(0.0, speed)
        log.append((t, height))
        if n % 2 == 0:
            x = 1.4 + t * 1.05
            track += [x, height + 0.35]
            mango = [["line", "white", 2, x, height + 0.3, x, height - 0.25], ["dot", "yellow", x, height - 0.4, 0.22]] if mass > 1 else []
            show.frame(*(mango if height > 0.7 else []), ["drone", x, height + 0.35, 0, 2.6])
        if height > 14:
            break
    return log


def settled(log, after):
    """How far off it was at worst from this second on, or None if it left for space."""
    if log[-1][1] > 14:
        return None
    return max(abs(h - TARGET) for t, h in log if t >= after)


def story(log, after):
    off = settled(log, after)
    if off is None:
        return False, f"After {log[-1][0]:.1f} seconds it was above 14 metres. We last saw it waving at a satellite."
    return off <= 0.1, f"From second {after} on, it was never more than {off * 100:.1f} cm off."


def judge(code, lab):
    empty = fly(code, lab.round("The drone alone", [0, -1.1, 20, 13], 42), 1.0)
    lab.goal(0, *story(empty, 8))
    loaded = fly(code, lab.round("With a mango", [0, -1.1, 20, 13], 42), 1.25)
    lab.goal(2, *story(loaded, 12))
    top = max(h for _, h in empty + loaded)
    lab.goal(1, top <= 11, f"The highest point was {top:.2f} m.")
