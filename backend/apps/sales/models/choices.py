from django.db import models


class SalesOrderStatus(models.TextChoices):
    """
    DRAFT -> CONFIRMED is the only user-driven step before fulfillment
    (spec section 5). PROCESSING is a real, valid status kept in the
    schema for the spec's own recommended 7-state lifecycle (section 4)
    and for a future "start processing/picking" action — mirroring
    Phase 10's `TransferStatus.IN_TRANSIT`/`PurchaseOrderStatus`
    precedent exactly — but nothing in Phase 12 transitions an order
    into it. PARTIALLY_FULFILLED/FULFILLED are reachable ONLY via
    fulfillment posting (see services/fulfillment.py's own
    `_refresh_fulfillment_status()`), never through the user-facing
    transition map (services/sales_orders.py's VALID_SO_TRANSITIONS).
    """

    DRAFT = "draft", "Draft"
    CONFIRMED = "confirmed", "Confirmed"
    PROCESSING = "processing", "Processing"
    PARTIALLY_FULFILLED = "partially_fulfilled", "Partially Fulfilled"
    FULFILLED = "fulfilled", "Fulfilled"
    CANCELLED = "cancelled", "Cancelled"
    CLOSED = "closed", "Closed"

    @classmethod
    def fulfillable_statuses(cls):
        """A sales fulfillment may only be created/posted against an
        order in one of these statuses (spec sections 31-32)."""
        return {cls.CONFIRMED, cls.PARTIALLY_FULFILLED}

    @classmethod
    def cancellable_statuses(cls):
        """Spec section 37: never cancellable once ANY quantity has been
        fulfilled — PARTIALLY_FULFILLED and FULFILLED are deliberately
        absent."""
        return {cls.DRAFT, cls.CONFIRMED, cls.PROCESSING}


class OrderSource(models.TextChoices):
    """Where the customer ordered. The website and the till say so themselves;
    for the rest, whoever types the order in says it."""

    WEBSITE = "website", "Website"
    POS = "pos", "Till"
    WHATSAPP = "whatsapp", "WhatsApp"
    INSTAGRAM = "instagram", "Instagram"
    FACEBOOK = "facebook", "Facebook"
    TIKTOK = "tiktok", "TikTok"
    VIBER = "viber", "Viber"
    PHONE = "phone", "Phone call"
    WALK_IN = "walk_in", "Walk-in"
    OTHER = "other", "Other"

    @classmethod
    def automatic(cls):
        return [cls.WEBSITE, cls.POS]

    @classmethod
    def chat(cls):
        return [cls.WHATSAPP, cls.INSTAGRAM, cls.FACEBOOK, cls.TIKTOK, cls.VIBER, cls.PHONE]

    @classmethod
    def by_hand(cls):
        """[(value, label)] a person may choose."""
        return [c for c in cls.choices if c[0] not in cls.automatic()]


class SalesFulfillmentStatus(models.TextChoices):
    """DRAFT -> POSTED is one-way — mirrors Phase 10's
    `GoodsReceiptStatus` exactly, including the same "a POSTED
    fulfillment is never cancellable" decision (see
    services/fulfillment.py's module docstring)."""

    DRAFT = "draft", "Draft"
    POSTED = "posted", "Posted"
    CANCELLED = "cancelled", "Cancelled"
