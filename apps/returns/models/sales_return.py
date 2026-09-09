"""
SalesReturn / SalesReturnLine (Phase 15). A RETURN is a request to give
goods back; a REFUND is money going back — kept as two separate
concepts throughout this module (spec's own explicit instruction).
`SalesReturn` owns the return workflow only; the actual money movement
is a `PaymentTransaction(transaction_type=REFUND)` created via
`apps.payments.services.create_refund()`/`process_refund()` directly —
see `services/returns.py:complete_return()`. No `ReturnPayment` model,
no duplicate refund ledger.

`SalesReturnLine` references `SalesOrderLine` directly rather than
re-snapshotting price/discount/tax onto itself. This does NOT violate
Development Rule 37 ("copy a live, mutable master-data value in at
creation time") — `SalesOrderLine`'s own commercial fields are already
frozen the moment its parent `SalesOrder` leaves DRAFT
(`SalesOrder.is_editable`/`_require_editable()`), and a return can only
ever be raised against an already-fulfilled (hence long past DRAFT)
line. Reading `sales_order_line.line_total` here is reading an
already-immutable historical document, not live master data — refund
value is computed proportionally from it (see
`services/returns.py:calculate_return_line_refund_amount()`), never
from the product's current price.
"""

import uuid
from decimal import Decimal

from django.core.validators import MinValueValidator
from django.db import models

from apps.tenants.models import TenantOwnedModel

from .choices import ReturnStatus


class SalesReturn(TenantOwnedModel):
    public_id = models.UUIDField(default=uuid.uuid4, editable=False, unique=True)

    sales_order = models.ForeignKey("sales.SalesOrder", on_delete=models.PROTECT, related_name="returns")
    warehouse = models.ForeignKey(
        "warehouses.Warehouse", on_delete=models.PROTECT, related_name="sales_returns",
        help_text="Where restockable lines physically go back — defaults to the sales order's own warehouse.",
    )

    return_number = models.CharField(max_length=32, editable=False, help_text="Server-generated (see services/numbering.py).")
    status = models.CharField(max_length=20, choices=ReturnStatus.choices, default=ReturnStatus.DRAFT, db_index=True)

    total_refund_amount = models.DecimalField(
        max_digits=14, decimal_places=4, default=Decimal("0"), validators=[MinValueValidator(0)],
        help_text="Sum of every line's refund_amount — server-computed, recalculated whenever lines change.",
    )

    requested_by = models.ForeignKey("accounts.User", null=True, blank=True, on_delete=models.SET_NULL, related_name="+")
    approved_by = models.ForeignKey("accounts.User", null=True, blank=True, on_delete=models.SET_NULL, related_name="+")
    received_by = models.ForeignKey("accounts.User", null=True, blank=True, on_delete=models.SET_NULL, related_name="+")
    rejected_by = models.ForeignKey("accounts.User", null=True, blank=True, on_delete=models.SET_NULL, related_name="+")
    cancelled_by = models.ForeignKey("accounts.User", null=True, blank=True, on_delete=models.SET_NULL, related_name="+")
    created_by = models.ForeignKey("accounts.User", null=True, blank=True, on_delete=models.SET_NULL, related_name="+")

    requested_at = models.DateTimeField(null=True, blank=True)
    approved_at = models.DateTimeField(null=True, blank=True)
    received_at = models.DateTimeField(null=True, blank=True)
    completed_at = models.DateTimeField(null=True, blank=True)
    rejected_at = models.DateTimeField(null=True, blank=True)
    cancelled_at = models.DateTimeField(null=True, blank=True)

    rejection_reason = models.CharField(max_length=255, blank=True, help_text="Why staff rejected this REQUEST — distinct from ReturnReason (why the CUSTOMER wants to return).")
    notes = models.TextField(blank=True)

    # Idempotency (spec's own convention, identical to GoodsReceipt/SalesFulfillment/Payment).
    idempotency_key = models.CharField(max_length=100, blank=True)

    class Meta:
        ordering = ["-created_at"]
        constraints = [
            models.UniqueConstraint(fields=["tenant", "return_number"], name="unique_sales_return_number_per_tenant"),
            models.UniqueConstraint(
                fields=["tenant", "idempotency_key"],
                condition=models.Q(idempotency_key__gt=""),
                name="unique_sales_return_idempotency_key_per_tenant",
            ),
        ]
        indexes = [
            models.Index(fields=["tenant", "status"]),
            models.Index(fields=["return_number"]),
            models.Index(fields=["sales_order"]),
        ]

    def __str__(self):
        return f"{self.return_number} ({self.status})"

    @property
    def is_editable(self):
        return self.status == ReturnStatus.DRAFT
