def steer(sensors, memory):
    seen = sum(sensors)
    if seen > 0.2:
        memory["side"] = sum(w * s for w, s in zip((-2, -1, 0, 1, 2), sensors)) / seen
    elif memory.get("side", 0):
        memory["side"] = 2.5 if memory["side"] > 0 else -2.5
    turn = 0.12 * memory.get("side", 0)
    return 0.32 + turn, 0.32 - turn
