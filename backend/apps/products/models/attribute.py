"""
Attribute foundation (Phase 06 spec sections 36-39): the mechanism that
lets Fashion track Color/Size, Electronics track RAM/Storage, and
Grocery track Weight/Expiry — all through the SAME Product model,
without a single fashion/electronics-specific column ever touching it.

Phase 06 built CHOICE options as a validated JSON list (`choices`) on
the definition, with values stored as plain text on ProductAttributeValue
— enough for a product-level descriptive attribute ("this laptop's
chassis is generally black"), but NOT enough for Phase 07's variants:
those need a stable, FK-referenceable option (for combination-signature
generation — see models/variant.py) with its own activation state and a
display label independent of its stable code (Phase 07 spec sections
60-61). `AttributeOption` below is that structure, added in Phase 07.

DECISION: `choices` (JSON) and `AttributeOption` (relational) now
coexist rather than one replacing the other. `choices` continues to
back Phase 06's ProductAttributeValue exactly as before — nothing about
that path changed. `AttributeOption` is the ONLY value source variants
use (via ProductVariantAttributeValue), enforced at the service layer:
a variant-defining attribute must be CHOICE type with
`is_variant_attribute=True` and real AttributeOption rows. An attribute
used for both purposes ends up with its allowed values defined in two
places — a known, documented overlap (see the Phase 07 report) rather
than a risky migration of Phase 06's existing, tested behavior.
"""

import uuid

from django.core.exceptions import ValidationError
from django.db import models
from django.db.models.functions import Lower

from apps.tenants.models import TenantOwnedModel


class AttributeDataType(models.TextChoices):
    TEXT = "text", "Text"
    NUMBER = "number", "Number"
    BOOLEAN = "boolean", "Boolean"
    DATE = "date", "Date"
    CHOICE = "choice", "Choice"


class AttributeDefinition(TenantOwnedModel):
    public_id = models.UUIDField(default=uuid.uuid4, editable=False, unique=True)
    name = models.CharField(max_length=100)
    code = models.SlugField(max_length=100, help_text="Machine-readable identifier, e.g. 'color', 'ram'.")
    data_type = models.CharField(max_length=10, choices=AttributeDataType.choices)
    unit_label = models.CharField(
        max_length=20,
        blank=True,
        help_text="Descriptive suffix for NUMBER attributes, e.g. 'GB', 'cm' — NOT the same as the Unit "
        "catalog (that's for inventory quantities; this is just a display label).",
    )
    choices = models.JSONField(
        default=list, blank=True, help_text="Allowed string values — only meaningful when data_type is CHOICE."
    )
    is_required = models.BooleanField(default=False)
    is_filterable = models.BooleanField(default=False, help_text="Reserved for a future attribute-based filter API.")
    is_variant_attribute = models.BooleanField(
        default=False,
        help_text="Must be True for this attribute to be usable when defining a ProductVariant "
        "(Phase 07) — see AttributeOption below and services/variant.py.",
    )
    is_active = models.BooleanField(default=True)

    class Meta:
        ordering = ["tenant_id", "name"]
        constraints = [
            models.UniqueConstraint(Lower("code"), "tenant", name="unique_attribute_code_per_tenant_ci"),
        ]
        indexes = [models.Index(fields=["tenant", "is_active"])]

    def __str__(self):
        return self.name

    def clean(self):
        super().clean()
        if self.data_type == AttributeDataType.CHOICE:
            if not self.choices:
                raise ValidationError({"choices": "At least one choice is required for a CHOICE attribute."})
            if not all(isinstance(c, str) and c.strip() for c in self.choices):
                raise ValidationError({"choices": "Choices must be a list of non-empty strings."})
        elif self.choices:
            raise ValidationError({"choices": "Choices are only meaningful for a CHOICE attribute."})


class ProductAttributeValue(models.Model):
    """One value, for one attribute, on one product. Exactly one of the
    four `value_*` columns is populated, matching `attribute.data_type`
    — enforced in clean()."""

    _FIELD_FOR_TYPE = {
        AttributeDataType.TEXT: "value_text",
        AttributeDataType.CHOICE: "value_text",
        AttributeDataType.NUMBER: "value_number",
        AttributeDataType.BOOLEAN: "value_boolean",
        AttributeDataType.DATE: "value_date",
    }

    product = models.ForeignKey("products.Product", on_delete=models.CASCADE, related_name="attribute_values")
    attribute = models.ForeignKey(AttributeDefinition, on_delete=models.PROTECT, related_name="product_values")

    value_text = models.CharField(max_length=255, blank=True)
    value_number = models.DecimalField(max_digits=14, decimal_places=4, null=True, blank=True)
    value_boolean = models.BooleanField(null=True, blank=True)
    value_date = models.DateField(null=True, blank=True)

    class Meta:
        constraints = [
            models.UniqueConstraint(fields=["product", "attribute"], name="unique_attribute_value_per_product"),
        ]
        indexes = [models.Index(fields=["attribute"])]

    def __str__(self):
        return f"{self.product} — {self.attribute}: {self.display_value()}"

    def display_value(self):
        return getattr(self, self._FIELD_FOR_TYPE[self.attribute.data_type])

    def clean(self):
        super().clean()
        if self.product_id and self.attribute_id and self.product.tenant_id != self.attribute.tenant_id:
            raise ValidationError("This attribute does not belong to the same tenant as the product.")

        expected_field = self._FIELD_FOR_TYPE[self.attribute.data_type]
        for field_name in self._FIELD_FOR_TYPE.values():
            value = getattr(self, field_name)
            is_populated = value not in (None, "")
            if field_name == expected_field and not is_populated:
                raise ValidationError({field_name: f"A value is required for a {self.attribute.data_type} attribute."})
            if field_name != expected_field and is_populated:
                raise ValidationError({field_name: "This field does not apply to this attribute's data type."})

        if self.attribute.data_type == AttributeDataType.CHOICE and self.value_text not in self.attribute.choices:
            raise ValidationError({"value_text": "Value is not one of this attribute's defined choices."})


class AttributeOption(models.Model):
    """
    A stable, structured value for a CHOICE attribute — Phase 07's
    building block for variant-defining attributes (Color: Black/White,
    Size: S/M/L, ...). Not usable for anything but CHOICE attributes;
    enforced in clean().

    `code` (stable, never renamed once used — same rule as Permission
    codes from Phase 04) is what combination signatures and future
    localization key off of; `value` is the display label and can change
    freely (Phase 07 spec sections 60-61).
    """

    public_id = models.UUIDField(default=uuid.uuid4, editable=False, unique=True)
    attribute = models.ForeignKey(AttributeDefinition, on_delete=models.CASCADE, related_name="options")
    value = models.CharField(max_length=100, help_text="Display label, e.g. 'Black'.")
    code = models.SlugField(max_length=100, help_text="Stable identifier, e.g. 'black'. Never renamed once used.")
    sort_order = models.PositiveIntegerField(default=0)
    is_active = models.BooleanField(default=True)
    created_at = models.DateTimeField(auto_now_add=True)
    updated_at = models.DateTimeField(auto_now=True)

    class Meta:
        ordering = ["attribute_id", "sort_order", "value"]
        constraints = [
            models.UniqueConstraint(Lower("code"), "attribute", name="unique_option_code_per_attribute_ci"),
        ]
        indexes = [models.Index(fields=["attribute", "is_active"])]

    def __str__(self):
        return f"{self.attribute.name}: {self.value}"

    def clean(self):
        super().clean()
        if self.attribute_id and self.attribute.data_type != AttributeDataType.CHOICE:
            raise ValidationError("Options can only be added to a CHOICE attribute.")
