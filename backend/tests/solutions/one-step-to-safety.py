from math import sqrt


def foot(position, speed, height):
    return position + speed * sqrt(height / 9.81)
