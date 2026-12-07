from django.db import models


class StockMovementType(models.TextChoices):
    """
    Every physical (or reserved-quantity) stock change is one of these
    (Phase 08 spec section 8). `ON_HAND_TYPES` vs `RESERVED_TYPES` below
    is the one place that distinguishes "this movement changes
    on_hand_quantity" from "this movement only changes reserved_quantity"
    — see StockMovement.affects_on_hand / affects_reserved.
    """

    OPENING = "opening", "Opening"
    RECEIPT = "receipt", "Receipt"
    ADJUSTMENT_IN = "adjustment_in", "Adjustment In"
    ADJUSTMENT_OUT = "adjustment_out", "Adjustment Out"
    TRANSFER_IN = "transfer_in", "Transfer In"
    TRANSFER_OUT = "transfer_out", "Transfer Out"
    RESERVATION = "reservation", "Reservation"
    RELEASE = "release", "Release"
    SALE = "sale", "Sale"  # Phase 12 — a normal, expected stock decrease, never an ADJUSTMENT_OUT
    # (which means "correction"); see services/stock.py:sell_stock().
    RETURN_IN = "return_in", "Return In"  # Phase 15 — restockable customer return, distinct from RECEIPT
    # (supplier receiving) even though both increase on_hand the same way; see services/stock.py:return_stock().

    @classmethod
    def on_hand_types(cls):
        """Movement types whose `quantity` is a signed delta applied to
        InventoryBalance.on_hand_quantity."""
        return {
            cls.OPENING,
            cls.RECEIPT,
            cls.ADJUSTMENT_IN,
            cls.ADJUSTMENT_OUT,
            cls.TRANSFER_IN,
            cls.TRANSFER_OUT,
            cls.SALE,
            cls.RETURN_IN,
        }

    @classmethod
    def reserved_types(cls):
        """Movement types whose `quantity` is a signed delta applied to
        InventoryBalance.reserved_quantity instead — on_hand never moves
        for these (Phase 08 spec section 20: "Reservations must not
        reduce physical on_hand_quantity")."""
        return {cls.RESERVATION, cls.RELEASE}


class TransferStatus(models.TextChoices):
    """
    DRAFT -> APPROVED -> COMPLETED is the path actually exercised by
    Phase 08's three exposed actions (approve/complete/cancel — spec
    section 31's own suggested endpoint list has no dedicated "ship"
    action). IN_TRANSIT is a real, valid status kept in the schema for
    the spec's own recommended 4-state lifecycle (section 17) and for a
    future phase to expose a dedicated ship/in-transit action without a
    migration — but nothing in Phase 08 transitions a transfer into it.
    Stock only actually moves at COMPLETED (spec section 19), never at
    APPROVED or IN_TRANSIT.
    """

    DRAFT = "draft", "Draft"
    APPROVED = "approved", "Approved"
    IN_TRANSIT = "in_transit", "In Transit"
    COMPLETED = "completed", "Completed"
    CANCELLED = "cancelled", "Cancelled"


class ReservationStatus(models.TextChoices):
    ACTIVE = "active", "Active"
    RELEASED = "released", "Released"


class StockCountStatus(models.TextChoices):
    DRAFT = "draft", "Draft"
    IN_PROGRESS = "in_progress", "In Progress"
    COMPLETED = "completed", "Completed"
    CANCELLED = "cancelled", "Cancelled"
