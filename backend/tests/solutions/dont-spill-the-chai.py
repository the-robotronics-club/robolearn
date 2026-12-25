from math import sqrt


def position(t, distance, top_speed, acceleration):
    top = min(top_speed, sqrt(distance * acceleration))
    ramp = top / acceleration
    total = distance / top + ramp
    if t >= total:
        return distance
    if t < ramp:
        return acceleration * t * t / 2
    if t > total - ramp:
        return distance - acceleration * (total - t) ** 2 / 2
    return top * (t - ramp / 2)
