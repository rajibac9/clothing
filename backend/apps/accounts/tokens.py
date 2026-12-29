"""
Email-verification and password-reset tokens.

Built entirely on Django's own `django.core.signing` (HMAC-SHA256 over
SECRET_KEY, the same machinery Django's session/cookie signing uses) —
not a custom cryptographic scheme, per the Phase 03 spec's explicit
instruction not to invent one.

Each purpose gets its own `salt`, so a verification token and a
password-reset token are never interchangeable even if somehow leaked
together — `signing.loads` fails closed on the wrong salt.

Single-use semantics without a dedicated "used tokens" table:
  - Email verification: the *handler* checks whether the account is
    already verified and treats a repeat as an idempotent no-op, not an
    error — replaying an old (still-unexpired) token just re-confirms
    something already true.
  - Password reset: the token embeds a short fingerprint of the
    password hash at issue time. The moment the password actually
    changes (via this reset or any other means), the fingerprint goes
    stale and the token stops validating — the same trick Django's own
    `PasswordResetTokenGenerator` uses internally.

Independent, configurable expiry per purpose (see
AUTH_EMAIL_VERIFICATION_TOKEN_TIMEOUT / AUTH_PASSWORD_RESET_TOKEN_TIMEOUT
in settings) is the reason this doesn't just reuse Django's
PasswordResetTokenGenerator directly — that class hard-codes a single
global settings.PASSWORD_RESET_TIMEOUT for every token it issues.
"""

import hashlib

from django.conf import settings
from django.core import signing

EMAIL_VERIFICATION_SALT = "apps.accounts.tokens.email_verification"
PASSWORD_RESET_SALT = "apps.accounts.tokens.password_reset"
INVITE_SALT = "apps.accounts.tokens.invite"


def _password_fingerprint(user):
    """Short, non-reversible fingerprint of the current password hash —
    changes the instant the password does, invalidating any outstanding
    reset token issued against the old one."""
    return hashlib.sha256(user.password.encode()).hexdigest()[:16]


def make_email_verification_token(user):
    return signing.dumps({"uid": str(user.public_id)}, salt=EMAIL_VERIFICATION_SALT)


def read_email_verification_token(token):
    """Returns the embedded public_id string, or None if the token is
    malformed, tampered with, or older than AUTH_EMAIL_VERIFICATION_TOKEN_TIMEOUT."""
    try:
        payload = signing.loads(
            token, salt=EMAIL_VERIFICATION_SALT, max_age=settings.AUTH_EMAIL_VERIFICATION_TOKEN_TIMEOUT
        )
    except signing.BadSignature:
        return None
    return payload.get("uid")


def make_password_reset_token(user):
    return signing.dumps(
        {"uid": str(user.public_id), "pwd": _password_fingerprint(user)}, salt=PASSWORD_RESET_SALT
    )


def make_invite_token(user):
    """The same as a reset token, but it lives for days: a new shop's owner may
    not read the email at once. Only for an account that has no password yet."""
    return signing.dumps({"uid": str(user.public_id), "pwd": _password_fingerprint(user)}, salt=INVITE_SALT)


def read_password_reset_payload(token):
    """
    Decode a reset token's payload if the signature is valid and it's
    within its lifetime — None otherwise. An invitation (make_invite_token)
    is read here too: it sets the first password the same way.

    Split from the fingerprint check (password_reset_token_matches)
    because the caller doesn't know *which* user to check the
    fingerprint against until it reads the embedded `uid` back out.
    """
    for salt, max_age in ((PASSWORD_RESET_SALT, settings.AUTH_PASSWORD_RESET_TOKEN_TIMEOUT), (INVITE_SALT, settings.AUTH_INVITE_TOKEN_TIMEOUT)):
        try:
            return signing.loads(token, salt=salt, max_age=max_age)
        except signing.BadSignature:
            continue
    return None


def password_reset_token_matches(payload, user):
    """True only if `payload` (from read_password_reset_payload) was
    issued for exactly this `user` and their password hasn't changed
    since — the fingerprint comparison is what makes the token single-use."""
    return payload.get("uid") == str(user.public_id) and payload.get("pwd") == _password_fingerprint(user)
