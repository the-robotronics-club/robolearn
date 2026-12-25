from math import acos, atan2, sin


def reach(x, y):
    c = (x * x + y * y - 0.4**2 - 0.3**2) / (2 * 0.4 * 0.3)
    if not -1 <= c <= 1:
        return None
    best = None
    for elbow in (acos(c), -acos(c)):
        # where the hand would be if the shoulder were at 0, and so how far the shoulder has to turn
        shoulder = atan2(y, x) - atan2(0.3 * sin(elbow), 0.4 + 0.3 * c)
        if best is None or sin(shoulder) > sin(best[0]):
            best = shoulder, elbow
    return best
