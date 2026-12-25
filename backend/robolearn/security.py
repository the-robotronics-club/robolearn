from __future__ import annotations

import base64
import hashlib
import hmac
import os
import secrets
from threading import BoundedSemaphore

_N, _R, _P = 2**14, 8, 1
# Each hash takes 16 MB and a moment of work, so a rush of sign-ins has to queue.
_turn = BoundedSemaphore(4)


def hash_password(password: str) -> str:
    salt = os.urandom(16)
    with _turn:
        digest = hashlib.scrypt(password.encode(), salt=salt, n=_N, r=_R, p=_P)
    return f"scrypt${_N}${_R}${_P}${base64.b64encode(salt).decode()}${base64.b64encode(digest).decode()}"


def verify_password(password: str, stored: str) -> bool:
    try:
        _, n, r, p, salt, digest = stored.split("$")
        expected = base64.b64decode(digest)
        with _turn:
            actual = hashlib.scrypt(
                password.encode(), salt=base64.b64decode(salt), n=int(n), r=int(r), p=int(p)
            )
    except (ValueError, TypeError):
        return False
    return hmac.compare_digest(actual, expected)


# Checked when a username does not exist, so both login failures cost the same time.
DUMMY_HASH = hash_password(secrets.token_hex(8))


def new_code(length: int) -> str:
    """Part of an address that nobody can guess, in letters and digits that do not look alike."""
    return "".join(secrets.choice("abcdefghjkmnpqrstuvwxyz23456789") for _ in range(length))


def new_token() -> str:
    return secrets.token_urlsafe(32)


def hash_token(token: str) -> str:
    return hashlib.sha256(token.encode()).hexdigest()
