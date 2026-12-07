"""
SalesFulfillment / SalesFulfillmentLine (Phase 12 spec sections 33-36).
Mirrors Phase 10's GoodsReceipt/GoodsReceiptLine shape closely — the
sell-side counterpart. A DRAFT fulfillment has no inventory effect;
POSTED is the one, one-way transition that calls Phase 08's
`sell_stock()` AND partially/fully releases the order line's
confirm-time `StockReservation` (see services/fulfillment.py).
"""

import uuid
from decimal import Decimal

from django.core.exceptions import ValidationError
from django.core.validators import MinValueValidator
from django.db import models

from apps.tenants.models import TenantOwnedModel

from .choices import SalesFulfillmentStatus


class SalesFulfillment(TenantOwnedModel):
    public_id = models.UUIDField(default=uuid.uuid4, editable=False, unique=True)

    sales_order = models.ForeignKey("sales.SalesOrder", on_delete=models.PROTECT, related_name="fulfillments")
    warehouse = models.ForeignKey("warehouses.Warehouse", on_delete=models.PROTECT, related_name="sales_fulfillments")

    fulfillment_number = models.CharField(max_length=32, editable=False)
    status = models.CharField(max_length=20, choices=SalesFulfillmentStatus.choices, default=SalesFulfillmentStatus.DRAFT, db_index=True)

    fulfilled_by = models.ForeignKey("accounts.User", null=True, blank=True, on_delete=models.SET_NULL, related_name="+")
    cancelled_by = models.ForeignKey("accounts.User", null=True, blank=True, on_delete=models.SET_NULL, related_name="+")

    fulfilled_at = models.DateTimeField(null=True, blank=True)
    cancelled_at = models.DateTimeField(null=True, blank=True)

    notes = models.TextField(blank=True)

    # Idempotency (spec section 38) — same pattern as GoodsReceipt's own.
    idempotency_key = models.CharField(max_length=100, blank=True)

    class Meta:
        ordering = ["-created_at"]
        constraints = [
            models.UniqueConstraint(fields=["tenant", "fulfillment_number"], name="unique_sf_number_per_tenant"),
            models.UniqueConstraint(
                fields=["tenant", "idempotency_key"],
                condition=models.Q(idempotency_key__gt=""),
                name="unique_sales_fulfillment_idempotency_key_per_tenant",
            ),
        ]
        indexes = [
            models.Index(fields=["tenant", "status"]),
            models.Index(fields=["fulfillment_number"]),
            models.Index(fields=["sales_order"]),
            models.Index(fields=["warehouse"]),
        ]

    def __str__(self):
        return f"{self.fulfillment_number} ({self.sales_order_id})"


class SalesFulfillmentLine(models.Model):
    fulfillment = models.ForeignKey(SalesFulfillment, on_delete=models.CASCADE, related_name="lines")
    sales_order_line = models.ForeignKey("sales.SalesOrderLine", on_delete=models.PROTECT, related_name="fulfillment_lines")

    product = models.ForeignKey("products.Product", on_delete=models.PROTECT, related_name="sales_fulfillment_lines")
    variant = models.ForeignKey(
        "products.ProductVariant", null=True, blank=True, on_delete=models.PROTECT, related_name="sales_fulfillment_lines"
    )
    unit = models.ForeignKey("products.Unit", null=True, blank=True, on_delete=models.PROTECT, related_name="+")

    quantity = models.DecimalField(max_digits=14, decimal_places=4, validators=[MinValueValidator(Decimal("0.0001"))])
    notes = models.TextField(blank=True)

    created_at = models.DateTimeField(auto_now_add=True)
    updated_at = models.DateTimeField(auto_now=True)

    class Meta:
        ordering = ["fulfillment_id", "id"]
        constraints = [
            models.CheckConstraint(condition=models.Q(quantity__gt=0), name="sf_line_quantity_positive"),
            models.UniqueConstraint(fields=["fulfillment", "sales_order_line"], name="unique_sf_line_per_so_line"),
        ]
        indexes = [
            models.Index(fields=["fulfillment"]),
            models.Index(fields=["sales_order_line"]),
            models.Index(fields=["product"]),
            models.Index(fields=["variant"]),
        ]

    def clean(self):
        super().clean()
        if self.sales_order_line_id and self.product_id and self.sales_order_line.product_id != self.product_id:
            raise ValidationError({"product": "This does not match the referenced sales order line's product."})
        if self.sales_order_line_id and self.sales_order_line.variant_id != self.variant_id:
            raise ValidationError({"variant": "This does not match the referenced sales order line's variant."})

    def __str__(self):
        target = self.variant or self.product
        return f"{self.fulfillment_id} — {target} x{self.quantity}"
