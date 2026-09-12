from ..choices import DeliveryChannel
from .base import NotificationChannel


class InAppChannel(NotificationChannel):
    """spec section 42: for in-app, delivery is immediate database
    availability — the `Notification` row already existing IS the
    delivery. No `NotificationDelivery` row is ever created for this
    channel (see `services.emit_event`); `send()` exists only so this
    channel satisfies the same interface as every other one."""

    code = DeliveryChannel.IN_APP

    def send(self, notification, delivery=None):
        return True
