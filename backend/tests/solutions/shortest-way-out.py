from collections import deque


def find_path(grid, start, goal):
    came, line = {start: None}, deque([start])
    while line:
        cell = line.popleft()
        if cell == goal:
            path = []
            while cell:
                path.append(cell)
                cell = came[cell]
            return path[::-1]
        r, c = cell
        for near in ((r + 1, c), (r - 1, c), (r, c + 1), (r, c - 1)):
            if grid[near[0]][near[1]] == "." and near not in came:
                came[near] = cell
                line.append(near)
    return None
