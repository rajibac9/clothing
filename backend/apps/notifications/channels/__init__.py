from ..choices import DeliveryChannel
from .email import EmailChannel
from .in_app import InAppChannel
from .push import PushChannel

# spec section 47 — the common abstraction every channel implements.
# Only IN_APP/EMAIL are ever actually invoked (constants.IMPLEMENTED_CHANNELS);
# PUSH is registered here purely so the interface/registry shape already
# supports it the day a real provider is configured.
CHANNEL_REGISTRY = {
    DeliveryChannel.IN_APP: InAppChannel(),
    DeliveryChannel.EMAIL: EmailChannel(),
    DeliveryChannel.PUSH: PushChannel(),
}

__all__ = ["CHANNEL_REGISTRY", "InAppChannel", "EmailChannel", "PushChannel"]
