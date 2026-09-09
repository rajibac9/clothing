"""
SalesOrderLine (Phase 12 spec sections 11-14, 16-18). `sku_snapshot`/
`barcode_snapshot`/`product_name_snapshot`/`list_price`/`unit_price` are
all SNAPSHOTS taken at line-creation time (spec section 13) — never a
live reference to Product/ProductVariant. If the product is later
renamed or repriced, every existing line keeps showing what it showed
when the order was placed.

PRICE OVERRIDE (spec section 18): `list_price` is what
`services/pricing.py:get_effective_selling_price()` actually computed
(Phase 07's `effective_selling_price`/`Product.selling_price`);
`unit_price` is what the customer was ACTUALLY charged — equal to
`list_price` unless a permission-gated override happened (checked in
the view, never here — see `apps/sales/views/sales_order.py`).
`price_override_reason`/`price_overridden_by` stay blank/null unless an
override actually occurred, giving `original_price`/`final_price`/
`override_reason`/`overridden_by` (spec's own suggested field names) a
home under this project's snapshot-field naming convention.
"""

from decimal import Decimal

from django.core.exceptions import ValidationError
from django.core.validators import MinValueValidator
from django.db import models


class SalesOrderLine(models.Model):
    sales_order = models.ForeignKey("sales.SalesOrder", on_delete=models.CASCADE, related_name="lines")

    product = models.ForeignKey("products.Product", on_delete=models.PROTECT, related_name="sales_order_lines")
    variant = models.ForeignKey(
        "products.ProductVariant", null=True, blank=True, on_delete=models.PROTECT, related_name="sales_order_lines"
    )
    unit = models.ForeignKey("products.Unit", null=True, blank=True, on_delete=models.PROTECT, related_name="+")

    sku_snapshot = models.CharField(max_length=64, blank=True)
    barcode_snapshot = models.CharField(max_length=64, blank=True)
    product_name_snapshot = models.CharField(max_length=255, blank=True)

    quantity = models.DecimalField(max_digits=14, decimal_places=4, validators=[MinValueValidator(Decimal("0.0001"))])
    fulfilled_quantity = models.DecimalField(max_digits=14, decimal_places=4, default=Decimal("0"), validators=[MinValueValidator(0)])
    # Phase 15 (Development Rule 44 — a backward-compatible extension of
    # an earlier phase's model): a running total incremented the moment
    # a return LINE is added to a return (reserving the claim, mirroring
    # StockReservation's reserve-then-release shape), decremented back if
    # that return is later REJECTED/CANCELLED before RECEIVED. Every
    # existing Phase 12/13/14 caller that never references this field is
    # completely unaffected — default 0.
    returned_quantity = models.DecimalField(max_digits=14, decimal_places=4, default=Decimal("0"), validators=[MinValueValidator(0)])

    list_price = models.DecimalField(max_digits=14, decimal_places=4, validators=[MinValueValidator(0)])
    unit_price = models.DecimalField(max_digits=14, decimal_places=4, validators=[MinValueValidator(0)])
    price_override_reason = models.CharField(max_length=255, blank=True)
    price_overridden_by = models.ForeignKey(
        "accounts.User", null=True, blank=True, on_delete=models.SET_NULL, related_name="+"
    )

    discount_amount = models.DecimalField(max_digits=14, decimal_places=4, default=Decimal("0"), validators=[MinValueValidator(0)])
    tax_amount = models.DecimalField(max_digits=14, decimal_places=4, default=Decimal("0"), validators=[MinValueValidator(0)])

    line_subtotal = models.DecimalField(max_digits=14, decimal_places=4, default=Decimal("0"))
    line_total = models.DecimalField(max_digits=14, decimal_places=4, default=Decimal("0"))

    notes = models.TextField(blank=True)

    created_at = models.DateTimeField(auto_now_add=True)
    updated_at = models.DateTimeField(auto_now=True)

    class Meta:
        ordering = ["sales_order_id", "id"]
        constraints = [
            models.CheckConstraint(condition=models.Q(quantity__gt=0), name="so_line_quantity_positive"),
            models.CheckConstraint(condition=models.Q(fulfilled_quantity__gte=0), name="so_line_fulfilled_quantity_non_negative"),
            # Defense in depth (spec section 32), the same discipline
            # Phase 10's PurchaseOrderLine already established.
            models.CheckConstraint(
                condition=models.Q(fulfilled_quantity__lte=models.F("quantity")), name="so_line_fulfilled_not_exceeding_ordered"
            ),
            # Phase 15 — same defense-in-depth discipline: you can only
            # return what was actually fulfilled/delivered, never more.
            models.CheckConstraint(condition=models.Q(returned_quantity__gte=0), name="so_line_returned_quantity_non_negative"),
            models.CheckConstraint(
                condition=models.Q(returned_quantity__lte=models.F("fulfilled_quantity")), name="so_line_returned_not_exceeding_fulfilled"
            ),
        ]
        indexes = [
            models.Index(fields=["sales_order"]),
            models.Index(fields=["product"]),
            models.Index(fields=["variant"]),
        ]

    def clean(self):
        super().clean()
        if self.variant_id and self.product_id and self.variant.product_id != self.product_id:
            raise ValidationError({"variant": "This variant does not belong to the given product."})

    def __str__(self):
        target = self.variant or self.product
        return f"{self.sales_order_id} — {target} x{self.quantity}"

    @property
    def remaining_quantity(self):
        return self.quantity - self.fulfilled_quantity

    @property
    def is_fully_fulfilled(self):
        return self.fulfilled_quantity >= self.quantity

    @property
    def remaining_returnable_quantity(self):
        """How much of what was actually DELIVERED hasn't already been
        claimed by a return (Phase 15) — never based on `quantity`
        (ordered), since undelivered stock was never in the customer's
        hands to return."""
        return self.fulfilled_quantity - self.returned_quantity

    @property
    def is_price_overridden(self):
        return self.unit_price != self.list_price
