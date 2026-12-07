"""
The event abstraction (spec section 48): every signal/periodic check in
this app builds one `NotificationEvent` and calls `emit_event()` — no
ERP module ever imports `channels/`, `rules.py`, or `Notification`
itself directly (spec section 3's "ERP business logic should not
contain large notification implementations").

`emit_event` is a thin re-export of `services.emit_event` — kept as its
own name/module so a caller reads `from apps.notifications.events import
emit_event` (the event interface) rather than reaching into the service
layer's internals directly.
"""

from dataclasses import dataclass, field
from decimal import Decimal
from typing import Optional

from .services import emit_event as _emit_event


@dataclass
class NotificationEvent:
    notification_type: str
    tenant: object  # apps.tenants.models.Tenant

    # Idempotency / dedup (spec sections 11-13, 49) — at least one of
    # these should be set for anything that could plausibly repeat.
    source_event_id: str = ""  # one-shot: "sale-10045-cancelled"
    dedup_key: str = ""  # ongoing condition: "low_stock:balance:<public_id>"

    entity_type: str = ""
    entity_id: str = ""
    action_type: str = ""

    context: dict = field(default_factory=dict)  # template variables + `metadata`
    metric_value: Optional[Decimal] = None  # compared against the rule's threshold, if any

    # Explicit recipients (self-notification: "your expense was approved",
    # "your password changed") bypass permission-based resolution entirely.
    recipient_ids: Optional[list] = None
    exclude_user_ids: frozenset = field(default_factory=frozenset)


def emit_event(event: NotificationEvent):
    return _emit_event(event)
