"""
Proves a shopper owns an email address before an order can hold stock.

Email for now. A text message to the phone can replace it later behind the
same two calls: `send_code` and `verify_code`.
"""

import secrets
from datetime import timedelta

from django.core import signing
from django.db import transaction
from django.utils import timezone
from django.utils.crypto import constant_time_compare, salted_hmac
from rest_framework import status

from apps.settings.models import Store

from ..emails import send_code_email
from ..exceptions import StorefrontError
from ..models import EmailCode

CODE_MINUTES = 10
MAX_ATTEMPTS = 5
RESEND_SECONDS = 60
PER_EMAIL_HOUR = 5
PER_SHOPPER_HOUR = 20
PER_STORE_HOUR = 300
PROOF_SECONDS = 30 * 60
PROOF_SALT = "storefront.email-proof"


def _keyed(kind, *parts):
    return salted_hmac(f"storefront.{kind}", "\x1f".join(map(str, parts)), algorithm="sha256").hexdigest()


def _too_many(message="Too many codes were sent. Please try again later."):
    return StorefrontError(message, code="too_many_codes", status_code=status.HTTP_429_TOO_MANY_REQUESTS)


def send_code(*, store, email, shopper=""):
    """Emails a six-digit code. `shopper` is the visitor's address, given by the
    site's server; only a keyed hash of it is kept, for the limits below."""
    email = email.strip().lower()
    requester = _keyed("requester", store.pk, shopper) if shopper else ""
    code = f"{secrets.randbelow(10**6):06d}"

    with transaction.atomic():
        # One at a time per shop, so parallel requests can't slip past the limits.
        Store.objects.select_for_update().get(pk=store.pk)
        now = timezone.now()
        recent = EmailCode.objects.filter(store=store, created_at__gt=now - timedelta(hours=1))
        mine = recent.filter(email=email)
        if mine.filter(created_at__gt=now - timedelta(seconds=RESEND_SECONDS)).exists():
            raise _too_many("A code was just sent. Please wait a minute before asking for another.")
        if (
            mine.count() >= PER_EMAIL_HOUR
            or (requester and recent.filter(requester_hash=requester).count() >= PER_SHOPPER_HOUR)
            or recent.count() >= PER_STORE_HOUR
        ):
            raise _too_many()
        row = EmailCode.objects.create(
            store=store,
            email=email,
            code_hash=_keyed("code", store.pk, email, code),
            requester_hash=requester,
            expires_at=now + timedelta(minutes=CODE_MINUTES),
        )

    if not send_code_email(store=store, email=email, code=code, minutes=CODE_MINUTES):
        row.delete()  # nothing arrived, so it must not count against them
        raise StorefrontError("We could not send the email. Please try again, or order on WhatsApp.", code="email_failed", status_code=503)
    return {"expiresIn": CODE_MINUTES * 60, "resendIn": RESEND_SECONDS}


def verify_code(*, store, email, code):
    """A right code gives a signed proof, good for one checkout's worth of time."""
    email = email.strip().lower()
    with transaction.atomic():
        row = EmailCode.objects.select_for_update().filter(store=store, email=email).order_by("-created_at", "-id").first()
        usable = row and row.used_at is None and row.expires_at > timezone.now() and row.attempts < MAX_ATTEMPTS
        right = False
        if usable:
            row.attempts += 1
            right = constant_time_compare(row.code_hash, _keyed("code", store.pk, email, code))
            if right:
                row.used_at = timezone.now()
            row.save(update_fields=["attempts", "used_at"])
    # Raised outside the transaction, or the failed attempt would be forgotten.
    if not right:
        raise StorefrontError("That code is wrong or has expired.", code="bad_code")
    return {"emailProof": signing.dumps({"s": store.pk, "e": email}, salt=PROOF_SALT), "expiresIn": PROOF_SECONDS}


def email_from_proof(*, store, proof):
    try:
        data = signing.loads(proof, salt=PROOF_SALT, max_age=PROOF_SECONDS)
    except signing.BadSignature:
        data = {}
    if data.get("s") != store.pk or not data.get("e"):
        raise StorefrontError("Please confirm your email again.", code="email_not_verified", status_code=status.HTTP_403_FORBIDDEN)
    return data["e"]


def forget_old_codes(now=None):
    """Codes are only useful for an hour (the longest limit); keep them a day."""
    cutoff = (now or timezone.now()) - timedelta(days=1)
    return EmailCode.objects.filter(created_at__lt=cutoff).delete()[0]
