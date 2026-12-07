"""
CashMovement (Phase 13 spec section 9) — a controlled, auditable cash
drawer change. No own `tenant` field — always reached through exactly
one `session`, the same "no redundant tenant FK for a model reached
through a single owning parent" pattern `SupplierContact`/
`SupplierAddress` (Phase 09) already established. Immutable once
created (spec: "do not allow arbitrary historical modification") —
`save()` on an existing row is refused, mirroring Phase 08's
`StockMovement` exactly; a correction is a new, compensating movement,
never an edit.
"""

from decimal import Decimal

from django.core.validators import MinValueValidator
from django.db import models

from common.exceptions.exceptions import ApplicationError

from .choices import CashMovementType


class CashMovement(models.Model):
    session = models.ForeignKey("pos.POSSession", on_delete=models.CASCADE, related_name="cash_movements")
    movement_type = models.CharField(max_length=10, choices=CashMovementType.choices, db_index=True)
    amount = models.DecimalField(max_digits=14, decimal_places=4, validators=[MinValueValidator(Decimal("0.0001"))])
    reason = models.CharField(max_length=255, blank=True)
    reference = models.CharField(max_length=100, blank=True)
    created_by = models.ForeignKey("accounts.User", null=True, blank=True, on_delete=models.SET_NULL, related_name="+")
    created_at = models.DateTimeField(auto_now_add=True)

    class Meta:
        ordering = ["-created_at"]
        constraints = [
            models.CheckConstraint(condition=models.Q(amount__gt=0), name="cash_movement_amount_positive"),
        ]
        indexes = [
            models.Index(fields=["session"]),
            models.Index(fields=["movement_type"]),
            models.Index(fields=["created_at"]),
        ]

    def save(self, *args, **kwargs):
        if self.pk is not None:
            raise ApplicationError("Cash movements are immutable once recorded; create a compensating movement instead.")
        super().save(*args, **kwargs)

    def delete(self, *args, **kwargs):
        raise ApplicationError("Cash movements can never be deleted — history is permanent.")

    def __str__(self):
        return f"{self.movement_type} {self.amount} — session {self.session_id}"
