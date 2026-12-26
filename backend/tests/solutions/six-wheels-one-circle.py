from math import atan2, hypot, pi


def wheel(x, y, radius, speed):
    ahead = speed * (1 - y / radius)
    left = speed * x / radius
    angle, fast = atan2(left, ahead), hypot(left, ahead)
    if angle > pi / 2:
        return angle - pi, -fast
    if angle < -pi / 2:
        return angle + pi, -fast
    return angle, fast
