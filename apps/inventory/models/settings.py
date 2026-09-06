"""
InventorySettings — one row per tenant, mirroring
apps.businesses.models.BusinessProfile's "OneToOneField extends Tenant"
shape exactly (Phase 05 precedent). Holds only the tenant-wide DEFAULT
negative-stock policy new InventoryBalance rows are seeded with at
creation time (Phase 08 spec section 13: "Tenant-level default... do not
overcomplicate").

This is a creation-time default only — never re-checked at movement
time. Once a balance exists, ITS OWN `allow_negative_stock` is the only
thing any stock-changing operation ever consults, so changing this
tenant-wide setting later never silently alters a warehouse/item that
was deliberately configured differently.
"""

from django.db import models


class InventorySettings(models.Model):
    tenant = models.OneToOneField(
        "tenants.Tenant",
        on_delete=models.CASCADE,
        related_name="inventory_settings",
    )
    default_allow_negative_stock = models.BooleanField(default=False)
    created_at = models.DateTimeField(auto_now_add=True)
    updated_at = models.DateTimeField(auto_now=True)

    def __str__(self):
        return f"Inventory settings for {self.tenant}"
