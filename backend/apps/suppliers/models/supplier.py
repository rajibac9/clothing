"""
Supplier — a tenant-owned business partner future Purchasing will place
orders against (Phase 09 spec sections 3-7).

TENANT OWNERSHIP DECISION (spec section 25 explicitly asks this be
inspected before implementation): the spec's own suggested field list
(section 4) includes both `tenant` and `business` on Supplier. This
project rejects the `business` FK, for the exact reason Phase 06
rejected it for Product/Category/Brand/AttributeDefinition (see
apps/products/services/product.py's module docstring): a
`BusinessProfile` is optional, deferred registration paperwork, never a
prerequisite for a tenant to have a product catalog — or, now, a
supplier list. Requiring one to exist first would add onboarding
friction for no real benefit, and `TenantOwnedModel` already gives
Supplier the one FK it actually needs. `Supplier` inherits
`apps.tenants.models.TenantOwnedModel` directly, exactly like `Product`.

`is_preferred` HERE vs. `SupplierProduct.is_preferred`: these are two
genuinely different concepts, not a spec inconsistency to silently
resolve one way. This field means "we generally prefer working with
this vendor overall" — informational, not exclusivity-enforced, and a
tenant may mark as many suppliers "preferred" as it likes. Spec section
22 is explicit and detailed that the SKU-specific "this supplier is the
one we buy THIS item from" concept is a completely different thing,
which must be exclusive per sellable item and lives on
`SupplierProduct.is_preferred` instead (see models/supplier_product.py).
Documented here and in the Phase 09 report to avoid any ambiguity.
"""

import uuid

from django.db import models
from django.db.models.functions import Lower

from common.validators import CURRENCY_CODE_VALIDATOR

from apps.tenants.models import TenantOwnedModel

from .choices import SupplierStatus, SupplierType


class Supplier(TenantOwnedModel):
    public_id = models.UUIDField(
        default=uuid.uuid4,
        editable=False,
        unique=True,
        help_text="Stable external identifier. Used in URLs instead of the internal primary key.",
    )
    name = models.CharField(max_length=255)
    code = models.CharField(max_length=32, help_text="Short reference code, unique within the tenant (case-insensitively).")
    supplier_type = models.CharField(max_length=20, choices=SupplierType.choices, default=SupplierType.OTHER)

    legal_name = models.CharField(max_length=255, blank=True)
    registration_number = models.CharField(max_length=100, blank=True)
    tax_number = models.CharField(max_length=100, blank=True)

    email = models.EmailField(blank=True)
    phone = models.CharField(max_length=30, blank=True)
    website = models.URLField(blank=True)
    description = models.TextField(blank=True)

    currency = models.CharField(
        max_length=3,
        blank=True,
        validators=[CURRENCY_CODE_VALIDATOR],
        help_text="This supplier's default quoting currency. Blank falls back to the tenant's own currency.",
    )
    payment_terms = models.CharField(max_length=100, blank=True, help_text="Free text, e.g. 'Net 30'.")

    status = models.CharField(max_length=10, choices=SupplierStatus.choices, default=SupplierStatus.ACTIVE, db_index=True)
    # General "we like this vendor" flag — see module docstring for why
    # this is NOT the SKU-specific preferred-supplier concept.
    is_preferred = models.BooleanField(default=False)

    notes = models.TextField(blank=True)

    class Meta:
        ordering = ["tenant_id", "name"]
        constraints = [
            models.UniqueConstraint(Lower("code"), "tenant", name="unique_supplier_code_per_tenant_ci"),
        ]
        indexes = [
            models.Index(fields=["tenant", "status"]),
            models.Index(fields=["code"]),
            models.Index(fields=["name"]),
        ]

    def __str__(self):
        return f"{self.name} ({self.code})"

    def save(self, *args, **kwargs):
        # Same normalization precedent as Product/ProductVariant.save().
        if self.code:
            self.code = self.code.strip().upper()
        super().save(*args, **kwargs)

    @property
    def effective_currency(self):
        """Falls back to the owning tenant's currency when this
        supplier hasn't been given its own — mirrors ProductVariant's
        effective_* price-inheritance properties (Phase 07)."""
        return self.currency or self.tenant.currency
