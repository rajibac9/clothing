"""Phase 20 choice enums."""

from django.db import models


class LoyaltyAccountStatus(models.TextChoices):
    ACTIVE = "active", "Active"
    SUSPENDED = "suspended", "Suspended"
    CLOSED = "closed", "Closed"

    @classmethod
    def terminal_statuses(cls):
        return {cls.CLOSED}


class PointTransactionType(models.TextChoices):
    EARN = "earn", "Earn"
    REDEEM = "redeem", "Redeem"
    BONUS = "bonus", "Bonus"
    ADJUSTMENT_IN = "adjustment_in", "Adjustment In"
    ADJUSTMENT_OUT = "adjustment_out", "Adjustment Out"
    EXPIRATION = "expiration", "Expiration"
    REVERSAL = "reversal", "Reversal"

    @classmethod
    def positive_types(cls):
        """Spec section 17's sign convention — these may only ever be
        posted with points > 0."""
        return {cls.EARN, cls.BONUS, cls.ADJUSTMENT_IN}

    @classmethod
    def negative_types(cls):
        """These may only ever be posted with points < 0."""
        return {cls.REDEEM, cls.EXPIRATION, cls.ADJUSTMENT_OUT}

    # REVERSAL is deliberately in neither set — a reversal corrects
    # whatever direction the original mistaken/returned transaction went
    # (see services/returns.py), so its own sign is validated only as
    # "non-zero", never a fixed direction.


class PointReferenceType(models.TextChoices):
    SALES_ORDER = "sales_order", "Sales Order"
    SALES_RETURN = "sales_return", "Sales Return"
    MANUAL_ADJUSTMENT = "manual_adjustment", "Manual Adjustment"
    EXPIRATION = "expiration", "Expiration"
