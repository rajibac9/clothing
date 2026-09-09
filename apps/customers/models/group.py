"""
CustomerGroup — a tenant-scoped classification (Regular/VIP/Wholesale/
...), generic and never hard-coded (Phase 11 spec section 10). Mirrors
Category/Brand's own shape exactly: `TenantOwnedModel` directly, a
2-state `is_active` lifecycle (a group is either usable or not — no
richer lifecycle is asked for, unlike Customer's own 4-state one),
`PROTECT` on the FK from Customer so an accidental group deletion can
never silently orphan/cascade through historical customers.
"""

import uuid

from django.db import models
from django.db.models.functions import Lower

from apps.tenants.models import TenantOwnedModel


class CustomerGroup(TenantOwnedModel):
    public_id = models.UUIDField(
        default=uuid.uuid4,
        editable=False,
        unique=True,
        help_text="Stable external identifier. Used in URLs instead of the internal primary key.",
    )
    name = models.CharField(max_length=100)
    code = models.CharField(max_length=32, help_text="Short reference code, unique within the tenant (case-insensitively).")
    description = models.TextField(blank=True)
    is_active = models.BooleanField(default=True)

    class Meta:
        ordering = ["tenant_id", "name"]
        constraints = [
            models.UniqueConstraint(Lower("code"), "tenant", name="unique_customer_group_code_per_tenant_ci"),
            models.UniqueConstraint(Lower("name"), "tenant", name="unique_customer_group_name_per_tenant_ci"),
        ]
        indexes = [models.Index(fields=["tenant", "is_active"])]

    def __str__(self):
        return f"{self.name} ({self.code})"

    def save(self, *args, **kwargs):
        if self.code:
            self.code = self.code.strip().upper()
        super().save(*args, **kwargs)
