"""
InventoryItem — the single "sellable unit" every other inventory model
(balance, movement, transfer line, reservation, count line) points to,
instead of each of them repeating their own nullable (product, variant)
pair plus its own "variant.product == product" consistency check five
times over (Phase 08 spec section 5).

    Simple product  -> InventoryItem(product=X, variant=None)
    Variable product -> InventoryItem(product=X, variant=<one of X's variants>)

Inherits apps.products.models.base.ProductOwnedModel — one level deeper
than Product itself, exactly like ProductVariant does — so
`.for_tenant(tenant)` resolves through `product__tenant` and
TenantScopedQuerySetMixin keeps working unchanged. `variant` is the only
field this adds on top of the base's `product` FK.
"""

from django.core.exceptions import ValidationError
from django.db import models

from apps.products.models.base import ProductOwnedModel
from apps.products.models.choices import ProductStatus


class InventoryItem(ProductOwnedModel):
    variant = models.ForeignKey(
        "products.ProductVariant",
        null=True,
        blank=True,
        on_delete=models.PROTECT,
        related_name="inventory_item",
        help_text="Null for a simple product's own inventory item; set for one specific variant's.",
    )

    class Meta:
        constraints = [
            # A simple product (variant IS NULL) gets exactly one
            # InventoryItem; a variant gets exactly one of its own. Two
            # separate partial constraints for the same reason Unit/Role
            # use two instead of one plain UniqueConstraint(product,
            # variant) — Postgres treats every NULL as distinct, so a
            # bare constraint would silently allow duplicate rows for the
            # same simple product.
            models.UniqueConstraint(
                fields=["product"], condition=models.Q(variant__isnull=True), name="unique_inventory_item_per_product"
            ),
            models.UniqueConstraint(
                fields=["variant"], condition=models.Q(variant__isnull=False), name="unique_inventory_item_per_variant"
            ),
        ]
        indexes = [models.Index(fields=["product"]), models.Index(fields=["variant"])]

    def clean(self):
        super().clean()
        if self.variant_id and self.variant.product_id != self.product_id:
            raise ValidationError({"variant": "This variant does not belong to the given product."})

    def __str__(self):
        return str(self.variant) if self.variant_id else str(self.product)

    # -- Convenience accessors (Phase 08 spec section 26's sample response) --

    @property
    def sku(self):
        return self.variant.sku if self.variant_id else self.product.sku

    @property
    def barcode(self):
        return self.variant.barcode if self.variant_id else self.product.barcode

    @property
    def unit(self):
        # Always the parent product's own Unit — ProductVariant has no
        # independent unit field (Phase 07 didn't introduce one; a
        # variant is always sold/counted in its product's unit).
        return self.product.unit

    @property
    def display_name(self):
        return self.variant.display_name if self.variant_id else self.product.name

    @property
    def is_effectively_active(self):
        return self.variant.is_effectively_active if self.variant_id else self.product.status == ProductStatus.ACTIVE
