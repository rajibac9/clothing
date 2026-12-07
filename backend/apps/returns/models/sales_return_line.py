from decimal import Decimal

from django.core.exceptions import ValidationError
from django.core.validators import MinValueValidator
from django.db import models


class SalesReturnLine(models.Model):
    sales_return = models.ForeignKey("returns.SalesReturn", on_delete=models.CASCADE, related_name="lines")
    sales_order_line = models.ForeignKey(
        "sales.SalesOrderLine", on_delete=models.PROTECT, related_name="return_lines",
        help_text="The original SOLD line this return is against — refund value is derived from it, never re-snapshotted.",
    )
    reason = models.ForeignKey("returns.ReturnReason", on_delete=models.PROTECT, related_name="return_lines")

    quantity = models.DecimalField(max_digits=14, decimal_places=4, validators=[MinValueValidator(Decimal("0.0001"))])

    # Line-level flag (spec's own explicit requirement) — a damaged or
    # defective item is NOT put back into sellable stock even though the
    # return itself is still refunded in full.
    is_restockable = models.BooleanField(default=True)
    condition_notes = models.TextField(blank=True, help_text="Inspection notes at receipt — deliberately a plain field here, not a separate ReturnInspection model (spec: 'not unless required').")

    # Server-computed at line-add time from sales_order_line's own
    # (already-frozen) commercial fields — see calculate_return_line_refund_amount().
    refund_amount = models.DecimalField(max_digits=14, decimal_places=4, default=Decimal("0"), validators=[MinValueValidator(0)])

    created_at = models.DateTimeField(auto_now_add=True)
    updated_at = models.DateTimeField(auto_now=True)

    class Meta:
        ordering = ["sales_return_id", "id"]
        constraints = [
            models.CheckConstraint(condition=models.Q(quantity__gt=0), name="return_line_quantity_positive"),
        ]
        indexes = [
            models.Index(fields=["sales_return"]),
            models.Index(fields=["sales_order_line"]),
        ]

    def clean(self):
        super().clean()
        if self.sales_return_id and self.sales_order_line_id:
            if self.sales_order_line.sales_order_id != self.sales_return.sales_order_id:
                raise ValidationError({"sales_order_line": "This line does not belong to the sales order being returned."})

    def __str__(self):
        return f"{self.sales_return_id} — line {self.sales_order_line_id} x{self.quantity}"
