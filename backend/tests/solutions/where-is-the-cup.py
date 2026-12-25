from math import cos, sin


def to_map(robot_x, robot_y, heading, ahead, left):
    x = robot_x + ahead * cos(heading) - left * sin(heading)
    y = robot_y + ahead * sin(heading) + left * cos(heading)
    return x, y
