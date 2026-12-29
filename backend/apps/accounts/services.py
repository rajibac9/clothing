"""
Authentication service layer — every multi-step or security-sensitive
auth operation goes through here rather than living inline in a view, so
it's independently testable and there's exactly one place each of these
behaviors is implemented (and later, audited).
"""

import logging

from django.contrib.auth import get_user_model
from django.core.exceptions import ValidationError as DjangoValidationError
from django.db import transaction
from django.utils import timezone
from rest_framework.exceptions import AuthenticationFailed, PermissionDenied
from rest_framework_simplejwt.exceptions import InvalidToken
from rest_framework_simplejwt.serializers import TokenRefreshSerializer
from rest_framework_simplejwt.token_blacklist.models import BlacklistedToken, OutstandingToken
from rest_framework_simplejwt.tokens import RefreshToken, TokenError

from common.exceptions.exceptions import ApplicationError

from .emails import AuthEmailService
from .models import LoginEvent, UserStatus
from .tokens import (
    make_email_verification_token,
    make_password_reset_token,
    password_reset_token_matches,
    read_email_verification_token,
    read_password_reset_payload,
)

User = get_user_model()
logger = logging.getLogger("erpfornepal.accounts")

GENERIC_LOGIN_ERROR = "Invalid email or password."
GENERIC_LINK_ERROR = "Invalid or expired link."


def _client_ip(request):
    forwarded = request.META.get("HTTP_X_FORWARDED_FOR")
    if forwarded:
        return forwarded.split(",")[0].strip()
    return request.META.get("REMOTE_ADDR")


def _normalize_email(email):
    return User.objects.normalize_email(email).lower()


class AuthService:
    # -- Registration --------------------------------------------------

    @staticmethod
    @transaction.atomic
    def register_user(*, email, password, first_name="", last_name="", phone=""):
        email = _normalize_email(email)
        if User.objects.filter(email=email).exists():
            # Registration IS allowed to reveal a duplicate — unlike
            # forgot-password/resend, a signup form telling you "that
            # email is taken" is normal, expected UX and not a
            # meaningful enumeration risk on its own.
            raise ApplicationError("An account with this email already exists.")

        user = User.objects.create_user(
            email=email, password=password, first_name=first_name, last_name=last_name, phone=phone
        )
        AuthEmailService.send_verification_email(user, make_email_verification_token(user))
        logger.info("accounts.user_registered", extra={"user_public_id": str(user.public_id)})
        return user

    # -- Login / logout / refresh ---------------------------------------

    @staticmethod
    def _issue_tokens(user):
        refresh = RefreshToken.for_user(user)
        return str(refresh.access_token), str(refresh), refresh["jti"]

    @staticmethod
    def _record_login_event(*, email, success, user=None, reason="", request=None, jti=""):
        LoginEvent.objects.create(
            user=user,
            email=email,
            success=success,
            reason=reason,
            ip_address=_client_ip(request) if request is not None else None,
            user_agent=(request.META.get("HTTP_USER_AGENT", "")[:255] if request is not None else ""),
            jti=jti,
        )

    @staticmethod
    def login(*, email, password, request=None):
        """
        Returns (user, access_token, refresh_token_str) on success.

        Raises AuthenticationFailed with a fully generic message for
        ANY credential problem — unknown email or wrong password are
        indistinguishable to the caller. Only once the password has
        been confirmed correct does an account-status problem get a
        specific message (PermissionDenied) — by then the caller has
        already proven they own the account, so it isn't an enumeration
        risk to tell them why they're blocked.
        """
        email = _normalize_email(email)
        try:
            user = User.objects.get(email=email)
        except User.DoesNotExist:
            AuthService._record_login_event(email=email, success=False, reason="no_such_user", request=request)
            raise AuthenticationFailed(GENERIC_LOGIN_ERROR)

        if not user.check_password(password):
            AuthService._record_login_event(
                email=email, user=user, success=False, reason="bad_password", request=request
            )
            raise AuthenticationFailed(GENERIC_LOGIN_ERROR)

        if user.status != UserStatus.ACTIVE:
            reason = user.status  # "inactive" or "suspended"
            AuthService._record_login_event(email=email, user=user, success=False, reason=reason, request=request)
            message = (
                "Your account has been suspended. Please contact support."
                if user.status == UserStatus.SUSPENDED
                else "Your account is inactive."
            )
            raise PermissionDenied(message)

        access, refresh_str, jti = AuthService._issue_tokens(user)
        user.last_login = timezone.now()
        user.save(update_fields=["last_login"])
        AuthService._record_login_event(email=email, user=user, success=True, request=request, jti=jti)
        logger.info("accounts.login_success", extra={"user_public_id": str(user.public_id)})
        return user, access, refresh_str

    @staticmethod
    def logout(*, refresh_token_str, user=None, all_devices=False):
        if all_devices and user is not None:
            AuthService.revoke_all_sessions(user)
            return
        if not refresh_token_str:
            return
        try:
            RefreshToken(refresh_token_str).blacklist()
        except TokenError:
            # Already expired/invalid/blacklisted — a no-op, not an error:
            # the caller's goal ("this token must not work anymore") is
            # already satisfied.
            pass

    @staticmethod
    def revoke_all_sessions(user):
        """Blacklist every outstanding, not-yet-blacklisted refresh token
        for `user` — used by password change/reset, and available for a
        future 'log out all devices' action."""
        already_blacklisted = BlacklistedToken.objects.filter(token__user=user).values_list("token_id", flat=True)
        outstanding = OutstandingToken.objects.filter(user=user).exclude(id__in=already_blacklisted)
        for token in outstanding:
            BlacklistedToken.objects.get_or_create(token=token)
        logger.info("accounts.all_sessions_revoked", extra={"user_public_id": str(user.public_id)})

    @staticmethod
    def refresh_access_token(refresh_token_str):
        """
        Returns (access_token_str, new_refresh_token_str).

        Delegates entirely to simplejwt's own TokenRefreshSerializer
        rather than reimplementing rotation/blacklisting — SIMPLE_JWT's
        ROTATE_REFRESH_TOKENS + BLACKLIST_AFTER_ROTATION settings make
        that serializer mint a new refresh token and blacklist the one
        just used. Raises simplejwt's InvalidToken (a subclass of DRF's
        AuthenticationFailed) for anything invalid/expired/blacklisted —
        mirroring simplejwt's own stock TokenRefreshView, which does this
        same try/except (the serializer itself raises the lower-level,
        non-DRF-aware TokenError, e.g. straight out of the blacklist check).
        """
        serializer = TokenRefreshSerializer(data={"refresh": refresh_token_str})
        try:
            serializer.is_valid(raise_exception=True)
        except TokenError as exc:
            raise InvalidToken(exc.args[0]) from exc
        return serializer.validated_data["access"], serializer.validated_data.get("refresh")

    # -- Email verification ----------------------------------------------

    @staticmethod
    @transaction.atomic
    def verify_email(*, token):
        public_id = read_email_verification_token(token)
        if public_id is None:
            raise ApplicationError(GENERIC_LINK_ERROR)
        try:
            user = User.objects.get(public_id=public_id)
        except (User.DoesNotExist, ValueError, TypeError, DjangoValidationError):
            raise ApplicationError(GENERIC_LINK_ERROR)

        if user.email_verified_at is None:
            # Replaying an already-verified account's link is a no-op,
            # not an error — the thing the token asked for is already true.
            user.email_verified_at = timezone.now()
            user.save(update_fields=["email_verified_at"])
            logger.info("accounts.email_verified", extra={"user_public_id": str(user.public_id)})
        return user

    @staticmethod
    def resend_verification(*, email):
        """Always looks the same to the caller regardless of whether the
        address belongs to an account or is already verified — see
        views.py for the response text."""
        email = _normalize_email(email)
        try:
            user = User.objects.get(email=email)
        except User.DoesNotExist:
            return
        if user.email_verified_at is not None:
            return
        AuthEmailService.send_verification_email(user, make_email_verification_token(user))

    # -- Password reset / change ------------------------------------------

    @staticmethod
    def request_password_reset(*, email):
        """Always looks the same to the caller — never reveals whether
        the address belongs to an account (Phase 03 spec section 23)."""
        email = _normalize_email(email)
        try:
            user = User.objects.get(email=email)
        except User.DoesNotExist:
            return
        if user.status != UserStatus.ACTIVE:
            # An account that can't log in anyway gets no reset link —
            # but this is never revealed to the caller either.
            return
        AuthEmailService.send_password_reset_email(user, make_password_reset_token(user))

    @staticmethod
    @transaction.atomic
    def reset_password(*, token, new_password):
        payload = read_password_reset_payload(token)
        if payload is None:
            raise ApplicationError(GENERIC_LINK_ERROR)
        try:
            user = User.objects.get(public_id=payload.get("uid"))
        except (User.DoesNotExist, ValueError, TypeError, DjangoValidationError):
            raise ApplicationError(GENERIC_LINK_ERROR)
        if not password_reset_token_matches(payload, user):
            raise ApplicationError(GENERIC_LINK_ERROR)

        user.set_password(new_password)
        # the link came by email, so the address is theirs
        user.email_verified_at = user.email_verified_at or timezone.now()
        user.save(update_fields=["password", "email_verified_at"])
        AuthService.revoke_all_sessions(user)
        logger.info("accounts.password_reset", extra={"user_public_id": str(user.public_id)})
        return user

    @staticmethod
    @transaction.atomic
    def change_password(*, user, current_password, new_password):
        if not user.check_password(current_password):
            raise ApplicationError("Current password is incorrect.")

        user.set_password(new_password)
        user.save(update_fields=["password"])
        # Security over convenience (Phase 03 spec section 69): every
        # existing session — including the one that just made this
        # request — is revoked. The frontend must expect to redirect to
        # login right after a successful password change.
        AuthService.revoke_all_sessions(user)
        logger.info("accounts.password_changed", extra={"user_public_id": str(user.public_id)})
