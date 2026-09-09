"""
PurchaseOrderLine (Phase 10 spec sections 8-13). `supplier_sku` and
`unit_cost` are SNAPSHOTS taken from SupplierProduct at the moment the
line is created (spec section 11) — never a live reference. If
SupplierProduct.unit_cost later changes from $10 to $12, every existing
PurchaseOrderLine keeps reading $10; only a NEW line created after the
change would see $12. `currency` deliberately has no line-level field —
a single PO is placed with one supplier in one currency (spec section
15's own wording: "Store currency ON THE PO"), so every line implicitly
shares `purchase_order.currency`.
"""

from decimal import Decimal

from django.core.exceptions import ValidationError
from django.core.validators import MinValueValidator
from django.db import models


class PurchaseOrderLine(models.Model):
    purchase_order = models.ForeignKey("purchasing.PurchaseOrder", on_delete=models.CASCADE, related_name="lines")

    product = models.ForeignKey("products.Product", on_delete=models.PROTECT, related_name="purchase_order_lines")
    variant = models.ForeignKey(
        "products.ProductVariant", null=True, blank=True, on_delete=models.PROTECT, related_name="purchase_order_lines"
    )
    supplier_product = models.ForeignKey(
        "suppliers.SupplierProduct",
        null=True,
        blank=True,
        on_delete=models.PROTECT,
        related_name="purchase_order_lines",
        help_text="Preferred (spec section 10) but not required — an ad-hoc line may omit it.",
    )

    description = models.CharField(max_length=255, blank=True)
    supplier_sku = models.CharField(max_length=64, blank=True, help_text="Snapshotted from SupplierProduct at creation.")

    quantity = models.DecimalField(max_digits=14, decimal_places=4, validators=[MinValueValidator(Decimal("0.0001"))])
    received_quantity = models.DecimalField(max_digits=14, decimal_places=4, default=Decimal("0"), validators=[MinValueValidator(0)])

    unit_cost = models.DecimalField(max_digits=14, decimal_places=4, validators=[MinValueValidator(0)])
    discount_amount = models.DecimalField(max_digits=14, decimal_places=4, default=Decimal("0"), validators=[MinValueValidator(0)])
    tax_amount = models.DecimalField(max_digits=14, decimal_places=4, default=Decimal("0"), validators=[MinValueValidator(0)])

    # Stored, recalculated on every write by services/calculations.py —
    # same reasoning as PurchaseOrder's own totals (see that model's
    # docstring).
    line_subtotal = models.DecimalField(max_digits=14, decimal_places=4, default=Decimal("0"))
    line_total = models.DecimalField(max_digits=14, decimal_places=4, default=Decimal("0"))

    expected_delivery_date = models.DateField(null=True, blank=True, help_text="Line-level override of the PO's own date.")
    notes = models.TextField(blank=True)

    created_at = models.DateTimeField(auto_now_add=True)
    updated_at = models.DateTimeField(auto_now=True)

    class Meta:
        ordering = ["purchase_order_id", "id"]
        constraints = [
            models.CheckConstraint(condition=models.Q(quantity__gt=0), name="po_line_quantity_positive"),
            models.CheckConstraint(condition=models.Q(received_quantity__gte=0), name="po_line_received_quantity_non_negative"),
            # Defense in depth (spec section 25) — the service layer is
            # the real enforcement point (with a friendly error), but no
            # code path, even a future bug, can ever persist an
            # over-received line past this.
            models.CheckConstraint(
                condition=models.Q(received_quantity__lte=models.F("quantity")), name="po_line_received_not_exceeding_ordered"
            ),
        ]
        indexes = [
            models.Index(fields=["purchase_order"]),
            models.Index(fields=["product"]),
            models.Index(fields=["variant"]),
            models.Index(fields=["supplier_product"]),
        ]

    def clean(self):
        super().clean()
        if self.variant_id and self.product_id and self.variant.product_id != self.product_id:
            raise ValidationError({"variant": "This variant does not belong to the given product."})

    def __str__(self):
        target = self.variant or self.product
        return f"{self.purchase_order_id} — {target} x{self.quantity}"

    @property
    def remaining_quantity(self):
        return self.quantity - self.received_quantity

    @property
    def is_fully_received(self):
        return self.received_quantity >= self.quantity
