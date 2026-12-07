"""
GoodsReceiptLine (Phase 10 spec section 23). `product`/`variant` are
denormalized from `purchase_order_line` for direct, convenient querying
— never an independent source of truth; `clean()` enforces they always
match. `unit` is a snapshot of the item's unit at receipt time, the
same historical-correctness reasoning Phase 08's StockMovement.unit
already established.
"""

from decimal import Decimal

from django.core.exceptions import ValidationError
from django.core.validators import MinValueValidator
from django.db import models


class GoodsReceiptLine(models.Model):
    goods_receipt = models.ForeignKey("purchasing.GoodsReceipt", on_delete=models.CASCADE, related_name="lines")
    purchase_order_line = models.ForeignKey(
        "purchasing.PurchaseOrderLine", on_delete=models.PROTECT, related_name="receipt_lines"
    )

    product = models.ForeignKey("products.Product", on_delete=models.PROTECT, related_name="goods_receipt_lines")
    variant = models.ForeignKey(
        "products.ProductVariant", null=True, blank=True, on_delete=models.PROTECT, related_name="goods_receipt_lines"
    )
    unit = models.ForeignKey("products.Unit", null=True, blank=True, on_delete=models.PROTECT, related_name="+")

    quantity = models.DecimalField(max_digits=14, decimal_places=4, validators=[MinValueValidator(Decimal("0.0001"))])
    notes = models.TextField(blank=True)

    created_at = models.DateTimeField(auto_now_add=True)
    updated_at = models.DateTimeField(auto_now=True)

    class Meta:
        ordering = ["goods_receipt_id", "id"]
        constraints = [
            models.CheckConstraint(condition=models.Q(quantity__gt=0), name="gr_line_quantity_positive"),
            # One line per PO line per receipt — a legitimate second
            # partial receipt against the same PO line is a SEPARATE
            # GoodsReceipt, not a second line within this one (mirrors
            # StockTransferLine's "unique per (transfer, item)" shape
            # from Phase 08).
            models.UniqueConstraint(fields=["goods_receipt", "purchase_order_line"], name="unique_gr_line_per_po_line"),
        ]
        indexes = [
            models.Index(fields=["goods_receipt"]),
            models.Index(fields=["purchase_order_line"]),
            models.Index(fields=["product"]),
            models.Index(fields=["variant"]),
        ]

    def clean(self):
        super().clean()
        if self.purchase_order_line_id and self.product_id and self.purchase_order_line.product_id != self.product_id:
            raise ValidationError({"product": "This does not match the referenced purchase order line's product."})
        if self.purchase_order_line_id and self.purchase_order_line.variant_id != self.variant_id:
            raise ValidationError({"variant": "This does not match the referenced purchase order line's variant."})

    def __str__(self):
        target = self.variant or self.product
        return f"{self.goods_receipt_id} — {target} x{self.quantity}"
