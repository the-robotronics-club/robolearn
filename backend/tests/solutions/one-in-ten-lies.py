def clean(reading, memory):
    last = memory.setdefault("last", [])
    if reading is not None:
        last.append(reading)
        del last[:-5]
    return sorted(last)[len(last) // 2] if last else 0
