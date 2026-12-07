"""
StockCount / StockCountLine — physical stock-count reconciliation
(Phase 08 spec sections 23-24). `expected_quantity` and `difference` on
each line are deliberately left blank until finalization: the "expected"
figure is defined as the CURRENT system quantity AT FINALIZE TIME (spec
section 24), not whatever it happened to be when the line was drafted —
stock can legitimately move (a receipt, another count) while a count is
still in progress, and finalizing must reconcile against reality at that
moment, not a stale snapshot. See services/counts.py:finalize_count().
"""

import uuid
from decimal import Decimal

from django.core.validators import MinValueValidator
from django.db import models

from apps.tenants.models import TenantOwnedModel

from .choices import StockCountStatus


class StockCount(TenantOwnedModel):
    public_id = models.UUIDField(default=uuid.uuid4, editable=False, unique=True)
    warehouse = models.ForeignKey("warehouses.Warehouse", on_delete=models.PROTECT, related_name="stock_counts")
    status = models.CharField(max_length=20, choices=StockCountStatus.choices, default=StockCountStatus.DRAFT, db_index=True)
    notes = models.TextField(blank=True)

    created_by = models.ForeignKey(
        "accounts.User", null=True, blank=True, on_delete=models.SET_NULL, related_name="+"
    )
    finalized_by = models.ForeignKey(
        "accounts.User", null=True, blank=True, on_delete=models.SET_NULL, related_name="+"
    )
    finalized_at = models.DateTimeField(null=True, blank=True)

    class Meta:
        ordering = ["-created_at"]
        indexes = [
            models.Index(fields=["tenant", "status"]),
            models.Index(fields=["warehouse"]),
        ]

    def __str__(self):
        return f"Stock count {self.public_id} ({self.status}) @ {self.warehouse}"


class StockCountLine(models.Model):
    count = models.ForeignKey(StockCount, on_delete=models.CASCADE, related_name="lines")
    item = models.ForeignKey("inventory.InventoryItem", on_delete=models.PROTECT, related_name="count_lines")

    counted_quantity = models.DecimalField(
        max_digits=16, decimal_places=4, null=True, blank=True, validators=[MinValueValidator(Decimal("0"))]
    )
    # Both filled ONLY at finalization — see module docstring.
    expected_quantity = models.DecimalField(max_digits=16, decimal_places=4, null=True, blank=True)
    difference = models.DecimalField(max_digits=16, decimal_places=4, null=True, blank=True)

    class Meta:
        constraints = [
            models.UniqueConstraint(fields=["count", "item"], name="unique_count_line_per_item"),
        ]
        indexes = [models.Index(fields=["item"])]

    def __str__(self):
        return f"{self.item} — counted {self.counted_quantity}"
