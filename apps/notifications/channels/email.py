"""
EmailChannel — reuses this project's OWN, already-configured email
infrastructure (`EMAIL_BACKEND`/`DEFAULT_FROM_EMAIL`, `config/settings/
base.py`, Phase 03) rather than inventing a second one (spec section 43:
"do not hard-code one email vendor into business logic"). Swapping the
backend (console -> SMTP -> a real provider) is an environment/settings
change, exactly like every other email this project already sends
(verification, password reset) — this channel needs no changes either way.
"""

from django.conf import settings
from django.core.mail import send_mail

from ..choices import DeliveryChannel
from .base import NotificationChannel


class EmailChannel(NotificationChannel):
    code = DeliveryChannel.EMAIL

    def send(self, notification, delivery=None):
        recipient_email = getattr(notification.recipient, "email", "")
        if not recipient_email:
            raise ValueError("Recipient has no email address on file.")
        send_mail(
            subject=notification.title,
            message=notification.message,
            from_email=settings.DEFAULT_FROM_EMAIL,
            recipient_list=[recipient_email],
            fail_silently=False,
        )
        return True
