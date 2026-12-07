"""
SupplierProduct — "Supplier X can supply SKU Y under these commercial
conditions" (Phase 09 spec sections 12-23). The most important model in
this app.

ARCHITECTURE DECISION — reuse apps.inventory.models.InventoryItem, or
reference Product/ProductVariant directly? Phase 08 built exactly this
"one sellable unit, simple product OR variant" abstraction already.
Reusing it here was seriously considered — it would avoid a THIRD copy
of the "variant.product == product" consistency check. It was rejected:
`InventoryItem` lives in `apps.inventory`, and linking a supplier to a
product has nothing to do with warehouses or stock levels — a tenant
must be able to record "Supplier X can supply this SKU" with zero
inventory tracking configured at all. Depending on `apps.inventory`
here would (a) create a real cross-module dependency running the wrong
direction for what the spec's own final-architecture diagram (section
56) shows as two independent siblings under TENANT, and (b) silently
provision an InventoryItem row (and implicitly, real inventory-tracking
surface area) as a side effect of pure vendor bookkeeping. So
`SupplierProduct` references `Product`/`ProductVariant` directly, with
its own consistency check in `clean()` — the same direct-reference
pattern `ProductVariantAttributeValue` (Phase 07) already uses.

TENANT OWNERSHIP: inherits `apps.tenants.models.TenantOwnedModel`
directly rather than deriving tenant through `supplier` or `product`
alone — this model genuinely spans two independent relations (Supplier,
Product), the same shape `StockTransfer`/`StockReservation` (Phase 08)
are in, for the identical reason: neither relation alone "owns" it, and
Development Rule 31 (a model spanning two chains must validate both
explicitly, never assume one) applies here exactly.
"""

import uuid
from decimal import Decimal

from django.core.exceptions import ValidationError
from django.core.validators import MinValueValidator
from django.db import models

from common.validators import CURRENCY_CODE_VALIDATOR

from apps.tenants.models import TenantOwnedModel


class SupplierProduct(TenantOwnedModel):
    public_id = models.UUIDField(default=uuid.uuid4, editable=False, unique=True)

    supplier = models.ForeignKey("suppliers.Supplier", on_delete=models.PROTECT, related_name="supplier_products")
    product = models.ForeignKey("products.Product", on_delete=models.PROTECT, related_name="supplier_products")
    variant = models.ForeignKey(
        "products.ProductVariant",
        null=True,
        blank=True,
        on_delete=models.PROTECT,
        related_name="supplier_products",
        help_text="Null for a simple product's own supplier relationship; set for one specific variant's.",
    )

    supplier_sku = models.CharField(
        max_length=64, blank=True, help_text="The supplier's own reference — never overwrites the ERP's own SKU."
    )
    supplier_barcode = models.CharField(max_length=64, blank=True)

    # Nullable: a relationship may be recorded before a firm price has
    # ever been quoted ("Supplier X can supply this, price TBD") — this
    # is a genuinely different meaning of NULL from ProductVariant's own
    # nullable price fields (which mean "inherit the parent's price").
    # Here NULL means "not yet quoted", full stop; there is no fallback.
    unit_cost = models.DecimalField(
        max_digits=14, decimal_places=4, null=True, blank=True, validators=[MinValueValidator(Decimal("0"))]
    )
    currency = models.CharField(
        max_length=3,
        blank=True,
        validators=[CURRENCY_CODE_VALIDATOR],
        help_text="Blank falls back to the supplier's own currency, then the tenant's.",
    )

    minimum_order_quantity = models.DecimalField(
        max_digits=14, decimal_places=4, null=True, blank=True, validators=[MinValueValidator(Decimal("0.0001"))]
    )
    order_multiple = models.DecimalField(
        max_digits=14, decimal_places=4, null=True, blank=True, validators=[MinValueValidator(Decimal("0.0001"))]
    )
    lead_time_days = models.PositiveIntegerField(null=True, blank=True)

    # The REAL SKU-specific preferred-supplier flag — see Supplier's own
    # module docstring for why this is distinct from Supplier.is_preferred.
    is_preferred = models.BooleanField(default=False)
    is_active = models.BooleanField(default=True)

    notes = models.TextField(blank=True)

    class Meta:
        ordering = ["tenant_id", "supplier_id"]
        constraints = [
            models.UniqueConstraint(
                fields=["supplier", "product"],
                condition=models.Q(variant__isnull=True),
                name="unique_supplier_product_no_variant",
            ),
            models.UniqueConstraint(
                fields=["supplier", "variant"],
                condition=models.Q(variant__isnull=False),
                name="unique_supplier_product_variant",
            ),
            # "Only one active preferred supplier per sellable item"
            # (spec section 22) — the DB-level backstop behind
            # services/supplier_products.py's atomic clear-then-set.
            models.UniqueConstraint(
                fields=["product"],
                condition=models.Q(is_preferred=True, is_active=True, variant__isnull=True),
                name="unique_preferred_supplier_per_product",
            ),
            models.UniqueConstraint(
                fields=["variant"],
                condition=models.Q(is_preferred=True, is_active=True, variant__isnull=False),
                name="unique_preferred_supplier_per_variant",
            ),
            # NULL passes a Postgres CHECK automatically (three-valued
            # logic — a NULL comparison is UNKNOWN, never FALSE), so
            # these read as "greater than zero WHEN supplied" with no
            # extra OR-isnull clause needed.
            models.CheckConstraint(condition=models.Q(minimum_order_quantity__gt=0), name="supplier_product_moq_positive"),
            models.CheckConstraint(condition=models.Q(order_multiple__gt=0), name="supplier_product_order_multiple_positive"),
        ]
        indexes = [
            models.Index(fields=["tenant", "supplier"]),
            models.Index(fields=["product"]),
            models.Index(fields=["variant"]),
            models.Index(fields=["supplier_sku"]),
        ]

    def clean(self):
        super().clean()
        if self.variant_id and self.product_id and self.variant.product_id != self.product_id:
            raise ValidationError({"variant": "This variant does not belong to the given product."})

    def __str__(self):
        target = self.variant or self.product
        return f"{self.supplier} -> {target}"

    @property
    def effective_currency(self):
        return self.currency or self.supplier.effective_currency

    @property
    def sellable_item(self):
        return self.variant or self.product
