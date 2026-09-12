from ..choices import DeliveryChannel
from .base import NotificationChannel


class PushChannel(NotificationChannel):
    """spec section 44 — the interface is prepared (Web Push and mobile
    Push can both implement this same `send()` signature later) but no
    provider is configured in this phase. Never actually invoked:
    `constants.IMPLEMENTED_CHANNELS` excludes PUSH, and
    `AlertRule.clean()` rejects any rule that names it."""

    code = DeliveryChannel.PUSH

    def send(self, notification, delivery=None):
        raise NotImplementedError("No push provider is configured (spec section 44).")
