"""
LoyaltyPointTransaction (Phase 20 spec sections 15-19, 44, 47) — the
IMMUTABLE ledger, the historical source of truth `LoyaltyAccount`'s own
stored balance fields are only ever a projection of. Every row is
created exactly once, by `services/ledger.py:_post_transaction()`, and
never edited afterward — `save()`/`delete()` below both refuse anything
but the initial insert, mirroring the immutable-once-decided discipline
`JournalEntry`/`PromotionUsage` already established.

SOURCE_AMOUNT SNAPSHOT (spec sections 21-22, 34): the exact qualifying
currency amount that produced an EARN transaction's `points` value is
stored here, once, at earn time — this is what lets a LATER return
reverse points using THAT SALE's own original rate/amount (spec section
34: "Do not recalculate using today's loyalty rules"), never the
program's current configuration, which may have changed since.

IDEMPOTENCY (spec section 33, mirroring `PromotionUsage`'s own
`UniqueConstraint(promotion, sales_order)`): `UniqueConstraint(loyalty_
account, reference_type, reference_id, transaction_type)` is the actual
concurrency-safe mechanism — a retried EARN/REVERSAL for the exact same
source event can never be double-posted, DB-enforced, not just an
app-level check-then-act.
"""

from django.core.exceptions import ValidationError
from django.db import models

from apps.businesses.models import BusinessOwnedModel

from .choices import PointReferenceType, PointTransactionType


class LoyaltyPointTransaction(BusinessOwnedModel):
    loyalty_account = models.ForeignKey("loyalty.LoyaltyAccount", on_delete=models.PROTECT, related_name="transactions")

    transaction_type = models.CharField(max_length=20, choices=PointTransactionType.choices)
    points = models.IntegerField(help_text="Signed. Positive for EARN/BONUS/ADJUSTMENT_IN, negative for REDEEM/EXPIRATION/ADJUSTMENT_OUT. REVERSAL may be either.")
    balance_after = models.PositiveIntegerField(help_text="LoyaltyAccount.points_balance immediately after this transaction posted.")

    # The currency amount behind an EARN (qualifying spend) or a
    # REVERSAL (the returned value) — see module docstring. Blank for
    # transaction types with no natural currency basis (BONUS/
    # ADJUSTMENT_*/EXPIRATION).
    source_amount = models.DecimalField(max_digits=14, decimal_places=4, null=True, blank=True)

    reference_type = models.CharField(max_length=20, choices=PointReferenceType.choices, blank=True)
    reference_id = models.CharField(max_length=64, blank=True, default="")

    description = models.CharField(max_length=255, blank=True)
    expires_at = models.DateTimeField(null=True, blank=True, help_text="Set only on EARN/BONUS when the program has expiry enabled.")

    created_by = models.ForeignKey("accounts.User", null=True, blank=True, on_delete=models.SET_NULL, related_name="+")

    class Meta:
        ordering = ["-created_at", "-pk"]
        constraints = [
            models.UniqueConstraint(
                fields=["loyalty_account", "reference_type", "reference_id", "transaction_type"],
                condition=models.Q(reference_id__gt=""),
                name="unique_loyalty_txn_per_reference",
            ),
            models.CheckConstraint(condition=~models.Q(points=0), name="loyalty_txn_points_non_zero"),
        ]
        indexes = [
            models.Index(fields=["business", "loyalty_account"]),
            models.Index(fields=["loyalty_account", "transaction_type"]),
            models.Index(fields=["reference_type", "reference_id"]),
            models.Index(fields=["expires_at"]),
        ]

    def __str__(self):
        return f"{self.loyalty_account_id} {self.transaction_type} {self.points:+d}"

    def clean(self):
        super().clean()
        if self.transaction_type in PointTransactionType.positive_types() and self.points <= 0:
            raise ValidationError({"points": f"'{self.transaction_type}' must be a positive amount."})
        if self.transaction_type in PointTransactionType.negative_types() and self.points >= 0:
            raise ValidationError({"points": f"'{self.transaction_type}' must be a negative amount."})

    def save(self, *args, **kwargs):
        if self.pk is not None:
            raise ValidationError("A posted loyalty point transaction can never be modified — post a REVERSAL instead.")
        super().save(*args, **kwargs)

    def delete(self, *args, **kwargs):
        raise ValidationError("A posted loyalty point transaction can never be deleted — it is the permanent historical ledger.")
