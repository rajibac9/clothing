from django.db import models


class POSSessionStatus(models.TextChoices):
    OPEN = "open", "Open"
    CLOSED = "closed", "Closed"


class CashMovementType(models.TextChoices):
    CASH_IN = "cash_in", "Cash In"
    CASH_OUT = "cash_out", "Cash Out"


class POSCartStatus(models.TextChoices):
    """
    DRAFT -> HELD -> DRAFT (resumed) is a real, two-way loop — the only
    2-way transition anywhere in this project's lifecycle fields, because
    "resuming" a held cart genuinely means "make it active again," not a
    one-way progression. CHECKOUT is deliberately NOT a persisted status
    (spec section 45's own "if a cart state machine would duplicate
    SalesOrder state, keep it minimal") — checkout runs as one atomic
    service call that goes straight from DRAFT to COMPLETED; there is no
    externally-observable moment where a cart sits "mid-checkout".
    """

    DRAFT = "draft", "Draft"
    HELD = "held", "Held"
    COMPLETED = "completed", "Completed"
    CANCELLED = "cancelled", "Cancelled"


class TenderType(models.TextChoices):
    """
    A minimal internal tender abstraction (spec section 11) — NOT a
    payment system. No amounts, no gateway integration, no settlement;
    just a label a future Payments phase can build on. Reused nowhere
    in this phase's own services — POSCart has no tender field yet,
    since nothing here needs to know HOW a sale was paid, only THAT it
    was completed.
    """

    CASH = "cash", "Cash"
    CARD = "card", "Card"
    DIGITAL = "digital", "Digital"
    OTHER = "other", "Other"
