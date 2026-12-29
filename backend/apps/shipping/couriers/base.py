"""Calling a courier, and telling "no" apart from "no idea"."""

import json
import socket
import urllib.error
import urllib.request
from dataclasses import dataclass, field
from decimal import Decimal, InvalidOperation
from urllib.parse import urlsplit

TIMEOUT_SECONDS = 15
MAX_ANSWER_BYTES = 8 * 1024 * 1024


class CourierRefused(Exception):
    """A clear no: nothing was made on their side. The text is for staff."""


class CourierUnsure(Exception):
    """No clear answer. Something may exist on their side, so never just try again."""


@dataclass
class Branch:
    name: str
    district: str = ""
    municipality: str = ""
    areas: list = field(default_factory=list)
    is_active: bool = True


@dataclass
class Booked:
    order_id: str
    tracking_url: str = ""
    charge: Decimal | None = None
    status: str = ""


class _NoRedirects(urllib.request.HTTPRedirectHandler):
    def redirect_request(self, *args, **kwargs):
        return None  # our key goes to the courier's address and nowhere else


def _read(raw):
    try:
        return json.loads(raw)
    except ValueError:
        return None


def _words(answer):
    """The human part of an error answer, whatever shape it has."""
    if isinstance(answer, str):
        return answer
    if isinstance(answer, list):
        return " ".join(filter(None, (_words(a) for a in answer)))
    if isinstance(answer, dict):
        for key in ("message", "Error", "error", "detail", "errors"):
            if answer.get(key):
                return _words(answer[key])
        return " ".join(f"{k}: {_words(v)}" for k, v in answer.items() if k not in ("exc", "exception", "exc_type", "_server_messages") and _words(v))
    return ""


def call(url, *, headers, body=None, method=None):
    """JSON in, JSON out. A 4xx is a clear no; a lost or broken answer is not."""
    address = urlsplit(url)
    if address.scheme != "https" and address.hostname != "127.0.0.1":  # plain http only to a fake courier on this computer
        raise CourierRefused("The courier's address must start with https://.")
    request = urllib.request.Request(
        url,
        data=None if body is None else json.dumps(body).encode(),
        method=method or ("GET" if body is None else "POST"),
        headers={"Accept": "application/json", "Content-Type": "application/json", "User-Agent": "Mozilla/5.0 (compatible; shop-backend)", **headers},
    )
    try:
        with urllib.request.build_opener(_NoRedirects).open(request, timeout=TIMEOUT_SECONDS) as response:
            answer = _read(response.read(MAX_ANSWER_BYTES))
    except urllib.error.HTTPError as exc:
        words = _words(_read(exc.read(MAX_ANSWER_BYTES)))[:250]
        if exc.code in (401, 403):
            raise CourierRefused("The courier does not accept our account key. Ask the platform admin to check it.") from None
        if 300 <= exc.code < 500:
            raise CourierRefused(words or f"The courier refused it ({exc.code}).") from None
        raise CourierUnsure(f"The courier's system had a problem ({exc.code}).") from None
    except urllib.error.URLError as exc:
        if isinstance(exc.reason, (ConnectionRefusedError, socket.gaierror)):
            raise CourierRefused("The courier can't be reached right now. Try again in a few minutes.") from None
        raise CourierUnsure("The courier did not answer.") from None
    except OSError:  # it took our message, then the line went quiet
        raise CourierUnsure("The courier did not answer in time.") from None
    if answer is None:
        raise CourierUnsure("The courier's answer could not be read.")
    return answer


def amount(value):
    try:
        number = Decimal(str(value))
    except InvalidOperation:
        return None
    return number.quantize(Decimal("0.01")) if number.is_finite() and 0 <= number < 10**9 else None


def web_link(value):
    value = str(value or "").strip()
    return value if len(value) <= 500 and urlsplit(value).scheme == "https" and " " not in value else ""


def clean(value):
    return " ".join(str(value or "").split())
