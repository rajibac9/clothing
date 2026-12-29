"""
Fonepay dynamic QR: one code that nearly every Nepali bank app and wallet pays.

Fonepay gives its own document only to merchants, so this follows three
developers' write-ups that agree with each other (sources in the website repo's
decisions/0038). NOT yet proven on Fonepay's servers: check it against the
document that comes with the merchant account before switching it on.

- Each shop has its own merchant account, so the money goes straight to it. The
  keys are in the server's .env, which also says whose they are.
- There is no message from Fonepay when somebody pays: we ask.
- An unpaid code may be answered "failed" as well as "pending". Only "success"
  means anything; everything else is "not paid yet".
"""

import hashlib
import hmac
import json
import urllib.error
import urllib.request
from dataclasses import dataclass
from urllib.parse import urlsplit

from django.conf import settings

TIMEOUT_SECONDS = 6  # the website waits 8 for us
MAX_ANSWER_BYTES = 256 * 1024
PATH = "/merchant/merchantDetailsForThirdParty/"


class FonepayError(Exception):
    """No usable answer. The text is for the log and for staff."""


@dataclass(frozen=True, repr=False)  # no repr: a key must never reach a log
class Account:
    merchant_code: str
    secret: str
    username: str
    password: str


def account_of(tenant):
    """The shop's own merchant account, or None."""
    row = settings.FONEPAY_ACCOUNTS.get(str(tenant.public_id))
    return Account(**row) if row and all(row.values()) else None


class _NoRedirects(urllib.request.HTTPRedirectHandler):
    def redirect_request(self, *args, **kwargs):
        return None  # our keys go to Fonepay and nowhere else


def _sign(account, *parts):
    return hmac.new(account.secret.encode(), ",".join(parts).encode(), hashlib.sha512).hexdigest()


def _post(account, method, body):
    url = f"{settings.FONEPAY_BASE_URL.rstrip('/')}{PATH}{method}"
    address = urlsplit(url)
    if address.scheme != "https" and address.hostname != "127.0.0.1":  # plain http only to a fake on this computer
        raise FonepayError("Fonepay's address must start with https://.")
    body = {**body, "merchantCode": account.merchant_code, "username": account.username, "password": account.password}
    request = urllib.request.Request(
        url, data=json.dumps(body).encode(), method="POST", headers={"Content-Type": "application/json", "Accept": "application/json"}
    )
    try:
        with urllib.request.build_opener(_NoRedirects).open(request, timeout=TIMEOUT_SECONDS) as response:
            answer = json.loads(response.read(MAX_ANSWER_BYTES))
    except urllib.error.HTTPError as exc:
        try:
            said = json.loads(exc.read(MAX_ANSWER_BYTES)).get("message")
        except (ValueError, AttributeError, OSError):
            said = None
        raise FonepayError(f"Fonepay said no ({exc.code}): {str(said or 'no reason given')[:200]}") from None
    except (OSError, ValueError):
        raise FonepayError("Fonepay did not answer.") from None
    if not isinstance(answer, dict):
        raise FonepayError("Fonepay's answer could not be read.")
    return answer


def _amount(value):
    """"4620" or "99.50": digits and at most one point."""
    return f"{value:.2f}".removesuffix(".00")


def make_qr(account, *, prn, amount, remarks1, remarks2):
    """The text inside the QR code. `prn` is our number for this one try, at most 25 characters."""
    amount = _amount(amount)
    answer = _post(
        account, "thirdPartyDynamicQrDownload",
        {
            "amount": amount, "prn": prn, "remarks1": remarks1, "remarks2": remarks2,
            "dataValidation": _sign(account, amount, prn, account.merchant_code, remarks1, remarks2),
        },
    )  # fmt: skip
    text = answer.get("qrMessage")
    if not isinstance(text, str) or not 20 <= len(text) <= 1000:
        raise FonepayError(f"Fonepay gave no QR code: {str(answer.get('message'))[:200]}")
    return text


def is_paid(account, *, prn):
    """Fonepay's trace number once it is paid, else None."""
    answer = _post(account, "thirdPartyDynamicQrGetStatus", {"prn": prn, "dataValidation": _sign(account, prn, account.merchant_code)})
    if str(answer.get("paymentStatus")).lower() != "success":
        return None
    if answer.get("prn") != prn:
        raise FonepayError("Fonepay answered about another payment.")
    return str(answer.get("fonepayTraceId") or "no trace number")[:60]
