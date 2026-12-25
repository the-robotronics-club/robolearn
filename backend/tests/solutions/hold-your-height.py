def thrust(height, speed, target, memory):
    error = target - height
    if abs(error) < 1:
        memory["sum"] = memory.get("sum", 0) + error * 0.02
    return 9.81 + 6 * error - 5 * speed + 4 * memory.get("sum", 0)
