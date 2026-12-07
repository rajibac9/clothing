"""
ProductVariant — a specific sellable/stockable version of a Product
(Phase 07 spec sections 3-9). "Classic T-Shirt" is a Product; "Classic
T-Shirt / Black / M" is a ProductVariant.

Inherits ProductOwnedModel (models/base.py), not TenantOwnedModel or
BusinessOwnedModel — tenant ownership is derived through `product`, with
no redundant, independently-settable `tenant` column that could ever
disagree with `product.tenant` (Phase 07 spec section 10).

Pricing fields are nullable — NULL means "inherit the product's own
price", never a duplicated copy of it (spec sections 14-17). See
`effective_selling_price` etc. below, which centralize that fallback so
nothing computes it ad hoc.

No separate `is_active` alongside `status`, for the same reason Product
itself has none (Phase 06): a second, independently-settable boolean
would just be one more thing that could disagree with the lifecycle
field. Reuses Product's own ProductStatus — it's the identical lifecycle
(DRAFT/ACTIVE/INACTIVE/ARCHIVED), not a variant-specific concept.
"""

import uuid

from django.core.validators import MinValueValidator
from django.db import models
from django.db.models.functions import Lower

from .base import ProductOwnedModel
from .choices import ProductStatus


class ProductVariant(ProductOwnedModel):
    # Overrides ProductOwnedModel's generic related_name
    # ("%(class)ss" -> "productvariants") with the far more ergonomic
    # "variants" — used throughout this app (product.variants.all(), the
    # has_variants check, etc.) and in the Phase 07 spec's own examples.
    product = models.ForeignKey(
        "products.Product", on_delete=models.CASCADE, related_name="variants", db_index=True
    )
    public_id = models.UUIDField(
        default=uuid.uuid4,
        editable=False,
        unique=True,
        help_text="Stable external identifier. Used in URLs instead of the internal primary key.",
    )
    sku = models.CharField(max_length=64, help_text="Normalized to uppercase, trimmed — see Product.sku.")
    barcode = models.CharField(max_length=64, blank=True)

    cost_price = models.DecimalField(
        max_digits=14, decimal_places=4, null=True, blank=True, validators=[MinValueValidator(0)]
    )
    selling_price = models.DecimalField(
        max_digits=14, decimal_places=4, null=True, blank=True, validators=[MinValueValidator(0)]
    )
    compare_at_price = models.DecimalField(
        max_digits=14, decimal_places=4, null=True, blank=True, validators=[MinValueValidator(0)]
    )

    status = models.CharField(max_length=10, choices=ProductStatus.choices, default=ProductStatus.DRAFT, db_index=True)

    # Internal integrity mechanism ONLY — never exposed via the API
    # (Phase 07 spec section 58). Deterministically derived from this
    # variant's attribute/option codes; see services/variant.py's
    # compute_combination_signature(). An empty string is itself a valid,
    # meaningful signature: "this product's one attribute-less default
    # variant" (spec section 27) — the unique constraint below still
    # limits a product to exactly one such row.
    combination_signature = models.CharField(max_length=500, blank=True, db_index=True)

    metadata = models.JSONField(default=dict, blank=True)

    class Meta:
        ordering = ["product_id", "sku"]
        constraints = [
            models.UniqueConstraint(Lower("sku"), "product", name="unique_variant_sku_per_product_ci"),
            models.UniqueConstraint(
                fields=["product", "combination_signature"], name="unique_variant_combination_per_product"
            ),
        ]
        indexes = [
            models.Index(fields=["product", "status"]),
            models.Index(fields=["sku"]),
            models.Index(fields=["barcode"]),
        ]

    def __str__(self):
        return f"{self.product.name} — {self.sku}"

    def save(self, *args, **kwargs):
        # Same normalization Product.save() applies — see that class.
        if self.sku:
            self.sku = self.sku.strip().upper()
        if self.barcode:
            self.barcode = self.barcode.strip()
        super().save(*args, **kwargs)

    # -- Price inheritance (Phase 07 spec sections 15-17, 54) --------------

    @property
    def effective_selling_price(self):
        return self.selling_price if self.selling_price is not None else self.product.selling_price

    @property
    def effective_cost_price(self):
        return self.cost_price if self.cost_price is not None else self.product.cost_price

    @property
    def effective_compare_at_price(self):
        return self.compare_at_price if self.compare_at_price is not None else self.product.compare_at_price

    # -- Lifecycle (Phase 07 spec sections 31-32) --------------------------

    @property
    def is_effectively_active(self):
        """A variant is only really sellable when BOTH it and its parent
        product are ACTIVE — checked here, once, rather than recomputed
        wherever it matters."""
        return self.status == ProductStatus.ACTIVE and self.product.status == ProductStatus.ACTIVE

    # -- Display (Phase 07 spec section 62) --------------------------------

    @property
    def display_name(self):
        """Generated, never stored — so it can never go stale relative
        to the product name or the variant's actual attribute values."""
        option_labels = " / ".join(
            value.option.value for value in self.attribute_values.select_related("option").order_by("attribute__name")
        )
        return f"{self.product.name} - {option_labels}" if option_labels else self.product.name

    @property
    def primary_image(self):
        return next((img for img in self.images.all() if img.is_primary), None)


class ProductVariantAttributeValue(models.Model):
    """
    One (attribute, option) pair defining part of a variant's identity —
    e.g. Color=Black. Relational by design (an FK to a real
    AttributeOption row, never a typed-value blob like Phase 06's
    ProductAttributeValue): variant-defining attributes are always
    CHOICE type (Phase 07 spec section 21), and a stable, referenceable
    option is exactly what combination-signature generation needs.
    """

    variant = models.ForeignKey(ProductVariant, on_delete=models.CASCADE, related_name="attribute_values")
    attribute = models.ForeignKey(
        "products.AttributeDefinition", on_delete=models.PROTECT, related_name="variant_values"
    )
    option = models.ForeignKey("products.AttributeOption", on_delete=models.PROTECT, related_name="variant_values")

    class Meta:
        constraints = [
            # No attribute appears twice on the same variant (spec section 24).
            models.UniqueConstraint(fields=["variant", "attribute"], name="unique_variant_attribute"),
        ]
        indexes = [models.Index(fields=["attribute"]), models.Index(fields=["option"])]

    def __str__(self):
        return f"{self.variant} — {self.attribute.name}: {self.option.value}"


class ProductVariantImage(models.Model):
    """
    Variant-specific media (Phase 07 spec sections 34-36) — deliberately
    a separate table from Phase 06's ProductImage rather than a shared
    polymorphic one: a plain FK to whichever parent it belongs to is
    simpler than a generic relation, and the two never need to be
    queried together as one collection. Same is_primary pattern as
    ProductImage (and Branch/Warehouse's is_default, Phase 05).

    `file` (Phase 23, apps.documents) mirrors `ProductImage.file` exactly
    — see that model's own docstring for the full reasoning.
    """

    variant = models.ForeignKey(ProductVariant, on_delete=models.CASCADE, related_name="images")
    image_url = models.URLField(blank=True, help_text="Set when this image is an externally-hosted URL — blank when `file` is set instead.")
    file = models.ForeignKey(
        "documents.File", null=True, blank=True, on_delete=models.PROTECT, related_name="product_variant_images",
        help_text="Set when this image was uploaded through the ERP (Phase 23) — blank when `image_url` is set instead.",
    )
    alt_text = models.CharField(max_length=255, blank=True)
    sort_order = models.PositiveIntegerField(default=0)
    is_primary = models.BooleanField(default=False)
    created_at = models.DateTimeField(auto_now_add=True)

    class Meta:
        ordering = ["sort_order", "id"]
        constraints = [
            models.UniqueConstraint(
                fields=["variant"], condition=models.Q(is_primary=True), name="unique_primary_image_per_variant"
            ),
            models.CheckConstraint(
                condition=(models.Q(image_url__gt="", file__isnull=True) | models.Q(image_url="", file__isnull=False)),
                name="variant_image_exactly_one_source",
            ),
        ]
        indexes = [models.Index(fields=["variant"]), models.Index(fields=["file"])]

    def __str__(self):
        return f"Image for {self.variant} (#{self.sort_order})"

    @property
    def resolved_url(self):
        if self.image_url:
            return self.image_url
        if self.file_id:
            from apps.documents.selectors import public_url_for

            return public_url_for(self.file)
        return ""
