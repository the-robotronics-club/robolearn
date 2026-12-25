def find_ball(picture):
    columns, rows = [], []
    for r, line in enumerate(picture):
        for c, (red, green, blue) in enumerate(line):
            if red > 1.4 * green and green > 1.4 * blue:
                columns.append(c)
                rows.append(r)
    if len(columns) < 60:
        return None
    return sorted(columns)[len(columns) // 2], sorted(rows)[len(rows) // 2]
