from collections import deque
from random import Random
from time import perf_counter

MAZE = """
########################
#S..#.....#......#.....#
###.#.###.#.####.#.###.#
#.....#.......##...#...#
#.###.#.######.#####.#.#
#.....#......#.....#.#.#
#.####.#.###.#.###...#.#
#.#....#...#...#.#.###.#
#.#.####.#.#####.#...#.#
#.#......#.....#.###.#.#
#.######.#####.#...#...#
#..............###.#..G#
########################
""".split()
WALLED = """
###############
#S....#.......#
#.###.#.#####.#
#.#...#.#...#.#
#.#.###.#.G.#.#
#.#.....#...#.#
#.#####.#####.#
#.............#
###############
""".split()


def find(grid, letter):
    return next((r, row.index(letter)) for r, row in enumerate(grid) if letter in row)


def distance(grid, start, goal):
    far, line = {start: 0}, deque([start])
    while line:
        r, c = cell = line.popleft()
        if cell == goal:
            return far[cell]
        for near in ((r + 1, c), (r - 1, c), (r, c + 1), (r, c - 1)):
            if grid[near[0]][near[1]] != "#" and near not in far:
                far[near] = far[cell] + 1
                line.append(near)
    return None


def big(size=150, seed=8):
    some = Random(seed)
    rows = [["#" if r in (0, size - 1) or c in (0, size - 1) or some.random() < 0.27 else "." for c in range(size)] for r in range(size)]
    rows[1][1] = rows[size - 2][size - 2] = "."
    return ["".join(row) for row in rows]


def cells(value):
    """The learner's path as a list of cells, or None."""
    if value is None:
        return None
    try:
        return [(int(r), int(c)) for r, c in value]
    except (TypeError, ValueError):
        raise Oops("find_path() should give back a list of cells such as [(1, 1), (1, 2)], or None.") from None


def trouble(grid, start, goal, path):
    """What is wrong with a path, and after how many cells; ("", n) when it is fine."""
    if not path:
        return ("You gave back None, but there is a way." if path is None else "Your path is empty."), 0
    if path[0] != start:
        return f"Your path starts at {path[0]}, not at the start {start}.", 0
    for n, (r, c) in enumerate(path):
        if n and abs(r - path[n - 1][0]) + abs(c - path[n - 1][1]) != 1:
            return f"From {path[n - 1]} to {path[n]} is not one step.", n
        if not (0 <= r < len(grid) and 0 <= c < len(grid[0])) or grid[r][c] == "#":
            return f"After {n} steps you walked into the wall at {path[n]}.", n
    return ("", len(path)) if path[-1] == goal else (f"Your path ends at {path[-1]}, and the goal is {goal}.", len(path))


def draw(show, grid, start, goal, path, sure, text=""):
    high = len(grid)
    show.still(["pixels", 0, 0, len(grid[0]), high, len(grid[0]), "".join("13212e" if x == "#" else "e4efee" for row in grid for x in row)])
    flag = [["dot", "orange", goal[1] + 0.5, high - goal[0] - 0.5, 0.36]]
    walk = [v for r, c in (path or [start])[: sure + 1] for v in (c + 0.5, high - r - 0.5)]
    steps = max(1, len(walk) // 2)
    for k in range(steps * 3 + 14):
        at = min(k / 3, steps - 1)
        n, part = int(at), at - int(at)
        x, y = walk[2 * n], walk[2 * n + 1]
        x2, y2 = (walk[2 * n + 2], walk[2 * n + 3]) if n + 1 < steps else (x, y)
        here = (x + (x2 - x) * part, y + (y2 - y) * part)
        show.frame(["line", "path", 6, *walk[: 2 * n + 2], *here], *flag, ["face", *here, 0.42], *([["text", "ink", len(grid[0]) / 2, 0.5, text]] if text else []))


def judge(code, lab):
    def ask(grid, start, goal):
        return cells(code.call("find_path", list(grid), start, goal))

    start, goal = find(MAZE, "S"), find(MAZE, "G")
    grid = [row.replace("S", ".").replace("G", ".") for row in MAZE]
    path = ask(grid, start, goal)
    problem, sure = trouble(grid, start, goal, path)
    draw(lab.round("The maze", [0, 0, len(grid[0]), len(grid)], 40), grid, start, goal, path, sure)
    lab.goal(0, not problem, problem or "Out, and not a scratch.")
    best = distance(grid, start, goal)
    steps = 0 if problem else len(path) - 1
    said = "It has to arrive first." if problem else f"Your way takes {steps} steps. The shortest one takes {best}."
    for seed in range(30 if steps == best else 0):
        small = big(16, seed)
        there = distance(small, (1, 1), (14, 14))
        other = ask(small, (1, 1), (14, 14))
        if there and (trouble(small, (1, 1), (14, 14), other)[0] or len(other) - 1 != there):
            steps, said = 0, "In this maze your way is the shortest, but in one of 30 other mazes it isn't."
            break
    lab.goal(1, steps == best, said)

    start, goal = find(WALLED, "S"), find(WALLED, "G")
    grid = [row.replace("S", ".").replace("G", ".") for row in WALLED]
    path = ask(grid, start, goal)
    problem, sure = trouble(grid, start, goal, path)
    draw(lab.round("Walled in", [0, 0, len(grid[0]), len(grid)], 40), grid, start, goal, path, sure if path else 0, "" if path else "None")
    lab.goal(2, path is None, "Right. It'll have to dig." if path is None else f"There is no way, but you gave back one. {problem}")

    grid = big()
    end = (len(grid) - 2, len(grid) - 2)
    began = perf_counter()
    path = ask(grid, (1, 1), end)
    took = perf_counter() - began
    problem, _ = trouble(grid, (1, 1), end, path)
    show = lab.round("A big map", [0, 0, 300, 150], 25)
    show.still(["pixels", 75, 0, 225, 150, 150, "".join("13212e" if x == "#" else "e4efee" for row in grid for x in row)])
    line = [v for r, c in path or [] for v in (c + 75.5, 149.5 - r)]
    for k in range(1, 41):
        show.frame(*([["line", "path", 4, *line[: 2 * max(1, len(line) * k // 80)]]] if line and not problem else []))
    lab.goal(3, not problem and took <= 3, problem or f"You needed {took:.2f} seconds for 22,500 cells.")
