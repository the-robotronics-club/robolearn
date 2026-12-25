from math import cos, degrees, hypot, pi, sin
from random import Random

SHOWN = [(2, 1.5, 0, 3, 1), (8, 1.2, pi / 2, 2.5, 1.5), (7.5, 3.5, pi, 3, -1), (3, 4, -pi / 4, 2, 1.5), (5, 1, 2.2, 3, -0.5)]


def truth(x, y, heading, ahead, left):
    return x + ahead * cos(heading) - left * sin(heading), y + ahead * sin(heading) + left * cos(heading)


def judge(code, lab):
    show = lab.round("Five looks around", [0, 0, 10, 5], 25)
    show.still(*[["dot", "faint", x + 0.5, y + 0.5, 0.03] for x in range(10) for y in range(5)])
    turned, wrong = 0, ""
    for n, case in enumerate(SHOWN):
        x, y, heading, ahead, left = case
        cup, said = truth(*case), code.numbers("to_map", 2, *case)
        good = hypot(said[0] - cup[0], said[1] - cup[1]) < 0.001
        for k in range(48):
            now = turned + (heading - turned) * min(1, k / 14)
            shapes = [["cup", *cup, 0.55]] if k > 14 else []
            if k > 14:
                shapes.append(["fill", "soft", x, y, *truth(x, y, heading, ahead + 0.6, left - 0.5), *truth(x, y, heading, ahead + 0.6, left + 0.5)])
            if k > 26:
                shapes += [["cross", "yellow", *said, 0.3], ["text", "yellow" if good else "white", 5, 4.6, "There it is" if good else "Your cross misses the cup"]]
            show.frame(*shapes, ["rover", x, y, now, 0.9])
        turned = heading
        story = f"Facing {degrees(heading):.0f}°, your answer was ({said[0]:.2f}, {said[1]:.2f}). The cup was at ({cup[0]:.2f}, {cup[1]:.2f})."
        if n == 0:
            lab.goal(0, good, "Spot on." if good else story)
        elif not good and not wrong:
            wrong = story
    lab.goal(1, not wrong, wrong or "Four turns, four cups.")
    some = Random(4)
    for _ in range(200):
        case = (some.uniform(-9, 9), some.uniform(-9, 9), some.uniform(-7, 7), some.uniform(0, 5), some.uniform(-3, 3))
        cup, said = truth(*case), code.numbers("to_map", 2, *case)
        if hypot(said[0] - cup[0], said[1] - cup[1]) >= 0.001:
            lab.goal(2, False, f"At ({case[0]:.1f}, {case[1]:.1f}), facing {degrees(case[2]):.0f}°, you missed by {hypot(said[0] - cup[0], said[1] - cup[1]):.2f} m.")
            return
    lab.goal(2, True, "All 200. The tea is still hot.")
