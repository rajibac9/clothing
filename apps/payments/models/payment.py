"""
Payment — the business-level payment AGGREGATE against one SalesOrder
(spec section 3). Exactly one per SalesOrder (`OneToOneField`) —
created the first time a payment is initiated for that order (see
`services/payments.py:get_or_create_payment()`); every actual movement
of money is a `PaymentTransaction` underneath it, never a field on this
row itself.

TENANT OWNERSHIP: inherits `apps.tenants.models.TenantOwnedModel`
directly, no `business` field — the same rejection Product/Supplier/
PurchaseOrder/SalesOrder/POSRegister already made (a `BusinessProfile`
is optional, deferred paperwork). `business` context, when needed, is
always derived through `sales_order.warehouse.business` (spec section
50: "prefer deriving them... instead of duplicating everything").

`amount_paid`/`amount_refunded` are STORED, recalculated columns —
never computed from a live query on every read — the same
"expensive-derived-value stays a stored, service-refreshed column"
reasoning `PurchaseOrder.total_amount`/`SalesOrder.total_amount`
already established; the underlying source of truth is always the sum
of this payment's own successful `PaymentTransaction` rows (see
`services/transactions.py:_refresh_payment_aggregate()`), never a
value any view/serializer sets directly.
"""

import uuid
from decimal import Decimal

from django.core.validators import MinValueValidator
from django.db import models

from common.validators import CURRENCY_CODE_VALIDATOR

from apps.tenants.models import TenantOwnedModel

from .choices import PaymentStatus


class Payment(TenantOwnedModel):
    public_id = models.UUIDField(default=uuid.uuid4, editable=False, unique=True)
    sales_order = models.OneToOneField("sales.SalesOrder", on_delete=models.PROTECT, related_name="payment")

    amount_due = models.DecimalField(max_digits=14, decimal_places=4, validators=[MinValueValidator(0)])
    amount_paid = models.DecimalField(max_digits=14, decimal_places=4, default=Decimal("0"), validators=[MinValueValidator(0)])
    amount_refunded = models.DecimalField(max_digits=14, decimal_places=4, default=Decimal("0"), validators=[MinValueValidator(0)])
    currency = models.CharField(max_length=3, validators=[CURRENCY_CODE_VALIDATOR])

    status = models.CharField(max_length=20, choices=PaymentStatus.choices, default=PaymentStatus.UNPAID, db_index=True)

    created_by = models.ForeignKey("accounts.User", null=True, blank=True, on_delete=models.SET_NULL, related_name="+")

    class Meta:
        ordering = ["-created_at"]
        indexes = [
            models.Index(fields=["tenant", "status"]),
            models.Index(fields=["sales_order"]),
        ]

    def __str__(self):
        return f"Payment for {self.sales_order.order_number} ({self.status})"

    @property
    def remaining_amount(self):
        return self.amount_due - self.amount_paid

    @property
    def refundable_amount(self):
        return self.amount_paid - self.amount_refunded
