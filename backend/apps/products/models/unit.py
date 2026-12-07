"""
Unit — a measurement unit a product can be sold/tracked in (PCS, KG, L,
...). Mirrors apps.roles.models.Role's system/tenant-scoped split
exactly: `tenant IS NULL` means a system unit (seeded once via
`manage.py seed_units`, available to every tenant, immutable via the
API); `tenant` set means a tenant's own custom unit. Same reason for two
partial unique constraints instead of one plain one — Postgres treats
every NULL as distinct, so a bare UniqueConstraint(tenant, code) would
silently allow duplicate system unit codes.

Not a TenantOwnedModel for the same reason Role isn't: `tenant` here is
nullable, which TenantOwnedModel's FK isn't.
"""

import uuid

from django.db import models
from django.db.models.functions import Lower


class Unit(models.Model):
    public_id = models.UUIDField(default=uuid.uuid4, editable=False, unique=True)
    tenant = models.ForeignKey(
        "tenants.Tenant",
        null=True,
        blank=True,
        on_delete=models.CASCADE,
        related_name="custom_units",
        help_text="Null for a system unit available to every tenant; set for one tenant's own custom unit.",
    )
    name = models.CharField(max_length=100)
    code = models.CharField(max_length=20, help_text="Short code, e.g. 'PCS', 'KG'.")
    symbol = models.CharField(max_length=10, blank=True, help_text="Display symbol, e.g. 'pcs', 'kg'.")
    decimal_precision = models.PositiveSmallIntegerField(
        default=0, help_text="How many decimal places a quantity in this unit may have (0 for whole pieces)."
    )
    is_active = models.BooleanField(default=True)
    is_system = models.BooleanField(default=False, help_text="True for the seeded units — immutable via the API.")
    created_at = models.DateTimeField(auto_now_add=True)
    updated_at = models.DateTimeField(auto_now=True)

    class Meta:
        ordering = ["tenant_id", "code"]
        constraints = [
            models.UniqueConstraint(Lower("code"), condition=models.Q(tenant__isnull=True), name="unique_system_unit_code"),
            models.UniqueConstraint(
                Lower("code"), "tenant", condition=models.Q(tenant__isnull=False), name="unique_tenant_unit_code"
            ),
        ]

    def __str__(self):
        return f"{self.name} ({self.code})"
