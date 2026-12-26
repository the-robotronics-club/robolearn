"""Asks Google who somebody is. All we ask for is a number that stays the same, and a name: never an email address.

This is the "server flow" of https://developers.google.com/identity/openid-connect/openid-connect
"""

from __future__ import annotations

import base64
import json
import time
import urllib.error
import urllib.parse
import urllib.request

from .config import settings

SIGN_IN = "https://accounts.google.com/o/oauth2/v2/auth"
TOKEN = "https://oauth2.googleapis.com/token"
ISSUERS = ("https://accounts.google.com", "accounts.google.com")


class GoogleError(Exception):
    """Google did not say who this is. The message is for the log of the server."""


def sign_in_address(back: str, state: str, nonce: str) -> str:
    """Where to send the browser. Google sends it back to `back`, which has to be registered there."""
    return f"{SIGN_IN}?" + urllib.parse.urlencode({
        "client_id": settings.google_client_id, "redirect_uri": back, "response_type": "code",
        "scope": "openid profile", "state": state, "nonce": nonce, "prompt": "select_account",
    })


def _exchange(code: str, back: str) -> dict:
    form = {
        "code": code, "client_id": settings.google_client_id, "client_secret": settings.google_client_secret,
        "redirect_uri": back, "grant_type": "authorization_code",
    }
    with urllib.request.urlopen(TOKEN, data=urllib.parse.urlencode(form).encode(), timeout=10) as response:
        return json.load(response)


def who(code: str, back: str, nonce: str) -> tuple[str, str]:
    """(number, name) of the person that Google sent back with this code."""
    try:
        part = _exchange(code, back)["id_token"].split(".")[1]
        facts = json.loads(base64.urlsafe_b64decode(part + "=" * (-len(part) % 4)))
        # The token comes straight from Google over HTTPS, so its signature adds nothing. What it says still has to fit.
        if facts["iss"] not in ISSUERS or facts["aud"] != settings.google_client_id or facts["nonce"] != nonce:
            raise GoogleError("The answer was meant for somebody else")
        if facts["exp"] < time.time() - 60:
            raise GoogleError("The answer is too old. Is the clock of this computer right?")
        number, name = facts["sub"], facts.get("name") or ""
    except urllib.error.HTTPError as exc:
        raise GoogleError(f"Google refused: {_reason(exc)}") from exc
    except (OSError, ValueError, LookupError, TypeError, AttributeError) as exc:
        raise GoogleError(f"No usable answer from Google: {type(exc).__name__}") from exc
    if not isinstance(number, str) or not number or len(number) > 255:
        raise GoogleError("The answer has no account number in it")
    return number, " ".join(str(name).split())[:60]


def _reason(exc: urllib.error.HTTPError) -> str:
    """Such as invalid_client, for a wrong secret."""
    try:
        return str(json.load(exc)["error"])[:80]
    except (OSError, ValueError, LookupError, TypeError):
        return str(exc.code)
