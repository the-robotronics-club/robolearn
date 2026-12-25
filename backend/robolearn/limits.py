"""Slows down password guessing, mass sign-ups and spam. The counts are in memory, so a restart clears them."""

from __future__ import annotations

import time
from collections import deque
from collections.abc import Hashable
from threading import Lock

from fastapi import HTTPException


class Limit:
    def __init__(self, times: int, minutes: int):
        self.times, self.seconds = times, minutes * 60
        self._used: dict[Hashable, deque[float]] = {}
        self._lock = Lock()

    def use(self, key: Hashable) -> None:
        """Counts one attempt, or refuses it when there have been too many."""
        now = time.monotonic()
        with self._lock:
            if len(self._used) > 5000:
                self._used = {k: used for k, used in self._used.items() if used[-1] > now - self.seconds}
            used = self._used.setdefault(key, deque())
            while used and used[0] <= now - self.seconds:
                used.popleft()
            if len(used) >= self.times:
                wait = int(used[0] + self.seconds - now) // 60 + 1
                raise HTTPException(429, f"Easy there, that was a lot of attempts. Try again in {wait} min.", {"Retry-After": str(wait * 60)})
            used.append(now)

    def give_back(self, key: Hashable) -> None:
        """The attempt turned out to be fine, so it does not count."""
        with self._lock:
            if used := self._used.get(key):
                used.pop()
                if not used:
                    del self._used[key]

    def clear(self) -> None:
        with self._lock:
            self._used.clear()


# A whole campus can share one address, so the limits per address are generous.
GUESSES = Limit(10, minutes=15)  # wrong passwords for one account from one address
GUESSES_IN_ALL = Limit(100, minutes=15)  # wrong passwords from one address
SIGN_UPS = Limit(100, minutes=60)  # new accounts from one address
POSTS = Limit(20, minutes=60)  # questions, answers, gallery entries and tutorials by one person
PICTURES = Limit(80, minutes=60)  # pictures for tutorials by one person
SUGGESTIONS = Limit(30, minutes=60)  # suggestions and reports from one address
VISITS = Limit(3000, minutes=60)  # messages with something to count, from one address
