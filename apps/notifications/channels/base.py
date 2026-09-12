"""
The common channel interface (spec section 47). Every channel takes a
`Notification` (already rendered — title/message are plain strings by
the time a channel ever sees them) and, for external channels, the
`NotificationDelivery` row tracking this specific attempt.

`send()` may raise — callers (`tasks.deliver_email`) are responsible for
catching, recording `last_error`, and deciding whether to retry (spec
sections 41, 78-79). A channel implementation itself never swallows an
error silently; ERP business logic staying safe from a delivery failure
(spec section 80) is the CALLER's responsibility, not this layer's.
"""

from abc import ABC, abstractmethod


class NotificationChannel(ABC):
    code = None

    @abstractmethod
    def send(self, notification, delivery=None):
        """Returns True on success. Raises on failure — never returns False."""
        raise NotImplementedError
