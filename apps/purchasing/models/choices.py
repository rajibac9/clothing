from django.db import models


class PurchaseOrderStatus(models.TextChoices):
    """
    DRAFT -> SUBMITTED -> APPROVED -> SENT is the user-driven path
    (see services/purchase_orders.py's VALID_PO_TRANSITIONS). CANCELLED
    is reachable from any of those four (spec section 7) but never once
    ANY quantity has been received. PARTIALLY_RECEIVED and RECEIVED are
    NOT reachable through that same user-facing transition map at all —
    they're computed and applied exclusively by
    services/goods_receipts.py's receiving side effect
    (_refresh_receiving_status), based purely on line quantities. CLOSED
    is reachable only from RECEIVED, always as an explicit user action
    (spec section 33: "Do not automatically close partially received
    POs" — and this project also never auto-closes a fully received one
    either, for the same "explicit human decision" reasoning Warehouse/
    Branch default-clearing and Product/Supplier archiving already use
    throughout this codebase).
    """

    DRAFT = "draft", "Draft"
    SUBMITTED = "submitted", "Submitted"
    APPROVED = "approved", "Approved"
    SENT = "sent", "Sent"
    PARTIALLY_RECEIVED = "partially_received", "Partially Received"
    RECEIVED = "received", "Received"
    CANCELLED = "cancelled", "Cancelled"
    CLOSED = "closed", "Closed"

    @classmethod
    def receivable_statuses(cls):
        """A goods receipt may only be created/posted against a PO in
        one of these statuses (spec section 26's SENT -> PARTIALLY_RECEIVED
        -> RECEIVED progression)."""
        return {cls.SENT, cls.PARTIALLY_RECEIVED}

    @classmethod
    def cancellable_statuses(cls):
        """Spec section 7: never cancellable once ANY quantity has been
        received."""
        return {cls.DRAFT, cls.SUBMITTED, cls.APPROVED, cls.SENT}

    @classmethod
    def editable_statuses(cls):
        """Lines and commercial header fields may only change while
        DRAFT (spec section 32) — everything past that point is either
        a lifecycle action or immutable history."""
        return {cls.DRAFT}


class GoodsReceiptStatus(models.TextChoices):
    """DRAFT -> POSTED is one-way (spec section 31: a POSTED receipt is
    never cancellable in this phase — see services/goods_receipts.py's
    module docstring for why). Only a DRAFT receipt (no inventory effect
    yet) may become CANCELLED."""

    DRAFT = "draft", "Draft"
    POSTED = "posted", "Posted"
    CANCELLED = "cancelled", "Cancelled"
