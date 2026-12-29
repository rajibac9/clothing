"""
Product — the one generic model every retail vertical shares (Phase 06
spec sections 3, 76). Fashion's Color/Size, Electronics' RAM/Storage,
and Grocery's Weight/Expiry all live in AttributeDefinition +
ProductAttributeValue (attribute.py), never as columns here — there is
no FashionProduct, ElectronicsProduct, or GroceryProduct, and there
never should be.

Inherits apps.tenants.models.TenantOwnedModel directly (not
apps.businesses.models.BusinessOwnedModel) — see this app's module-level
ARCHITECTURE note in services.py for why: a BusinessProfile is optional,
deferred registration paperwork, not a prerequisite for having a
product catalog. Tenant is the operational boundary Phase 02 already
established, and TenantOwnedModel's own original docstring (Phase 02)
used Product as its example for exactly this reason.
"""

import uuid
from decimal import Decimal

from django.core.validators import MinValueValidator
from django.db import models
from django.db.models.functions import Lower

from apps.tenants.models import TenantOwnedModel

from .choices import ProductStatus, ProductType


class Product(TenantOwnedModel):
    public_id = models.UUIDField(
        default=uuid.uuid4,
        editable=False,
        unique=True,
        help_text="Stable external identifier. Used in URLs instead of the internal primary key.",
    )
    name = models.CharField(max_length=255)
    slug = models.SlugField(max_length=280)
    sku = models.CharField(max_length=64, help_text="Stock Keeping Unit — normalized to uppercase, trimmed.")
    barcode = models.CharField(
        max_length=64, blank=True, help_text="Optional. Whitespace-trimmed only — digits/leading zeros preserved exactly."
    )
    short_description = models.CharField(max_length=500, blank=True)
    description = models.TextField(blank=True)

    category = models.ForeignKey(
        "products.Category", null=True, blank=True, on_delete=models.PROTECT, related_name="products"
    )
    brand = models.ForeignKey(
        "products.Brand", null=True, blank=True, on_delete=models.PROTECT, related_name="products"
    )
    unit = models.ForeignKey(
        "products.Unit", null=True, blank=True, on_delete=models.PROTECT, related_name="products"
    )

    product_type = models.CharField(max_length=10, choices=ProductType.choices, default=ProductType.PHYSICAL)

    cost_price = models.DecimalField(
        max_digits=14, decimal_places=4, default=Decimal("0"), validators=[MinValueValidator(Decimal("0"))]
    )
    selling_price = models.DecimalField(
        max_digits=14, decimal_places=4, default=Decimal("0"), validators=[MinValueValidator(Decimal("0"))]
    )
    compare_at_price = models.DecimalField(
        max_digits=14, decimal_places=4, null=True, blank=True, validators=[MinValueValidator(Decimal("0"))]
    )
    # Shops type the price a customer pays, VAT already inside. Turning this off
    # keeps the product off the website, which only shows final prices.
    tax_inclusive = models.BooleanField(default=True)

    status = models.CharField(max_length=10, choices=ProductStatus.choices, default=ProductStatus.DRAFT, db_index=True)

    # Non-critical, flexible extension point (Phase 06 spec section 40)
    # — never a home for category_id/brand_id/sku/price/quantity, which
    # must always stay structured, queryable columns/FKs.
    metadata = models.JSONField(default=dict, blank=True)

    class Meta:
        ordering = ["tenant_id", "name"]
        constraints = [
            models.UniqueConstraint(Lower("sku"), "tenant", name="unique_product_sku_per_tenant_ci"),
            models.UniqueConstraint(Lower("slug"), "tenant", name="unique_product_slug_per_tenant_ci"),
            models.UniqueConstraint(
                Lower("barcode"),
                "tenant",
                condition=models.Q(barcode__gt=""),
                name="unique_product_barcode_per_tenant_ci",
            ),
        ]
        indexes = [
            models.Index(fields=["tenant", "status"]),
            models.Index(fields=["sku"]),
            models.Index(fields=["barcode"]),
            models.Index(fields=["category"]),
            models.Index(fields=["brand"]),
        ]

    def __str__(self):
        return f"{self.name} ({self.sku})"

    def save(self, *args, **kwargs):
        # Defense in depth (see Tenant/User's own save() overrides from
        # earlier phases): normalized here too, not just in the service,
        # so Django Admin or any other write path can't bypass it.
        if self.sku:
            self.sku = self.sku.strip().upper()
        if self.barcode:
            self.barcode = self.barcode.strip()
        super().save(*args, **kwargs)

    @property
    def primary_image(self):
        return next((img for img in self.images.all() if img.is_primary), None)
