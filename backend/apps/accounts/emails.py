"""
Authentication email sending — a thin, dedicated abstraction so future
phases (order confirmations, low-stock alerts, security notices, ...)
have one obvious place to add their own `send_*` alongside these, all on
top of Django's own `send_mail` rather than each view formatting a
message inline.

Plain text only for Phase 03 — HTML templates are a presentation concern
for whenever a real design is attached to these, not a Phase 03 requirement.
"""

import logging

from django.conf import settings
from django.core.mail import send_mail

logger = logging.getLogger("erpfornepal.accounts")


class AuthEmailService:
    @staticmethod
    def send_verification_email(user, token):
        link = f"{settings.FRONTEND_URL}/verify-email?uid={user.public_id}&token={token}"
        send_mail(
            subject="Verify your ERP for Nepal account",
            message=(
                f"Hi {user.first_name or user.email},\n\n"
                f"Please verify your email address to finish setting up your account:\n\n"
                f"{link}\n\n"
                f"This link expires in {settings.AUTH_EMAIL_VERIFICATION_TOKEN_TIMEOUT // 3600} hours. "
                f"If you didn't create this account, you can ignore this email.\n"
            ),
            from_email=settings.DEFAULT_FROM_EMAIL,
            recipient_list=[user.email],
        )
        logger.info("accounts.verification_email_sent", extra={"user_public_id": str(user.public_id)})

    @staticmethod
    def send_password_reset_email(user, token):
        link = f"{settings.FRONTEND_URL}/reset-password?uid={user.public_id}&token={token}"
        send_mail(
            subject="Reset your ERP for Nepal password",
            message=(
                f"Hi {user.first_name or user.email},\n\n"
                f"We received a request to reset your password. If this was you, "
                f"use the link below — it expires in "
                f"{settings.AUTH_PASSWORD_RESET_TOKEN_TIMEOUT // 60} minutes:\n\n"
                f"{link}\n\n"
                f"If you didn't request this, you can safely ignore this email — "
                f"your password has not been changed.\n"
            ),
            from_email=settings.DEFAULT_FROM_EMAIL,
            recipient_list=[user.email],
        )
        logger.info("accounts.password_reset_email_sent", extra={"user_public_id": str(user.public_id)})
