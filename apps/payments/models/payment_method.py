"""
PaymentMethod — HOW a customer pays (spec section 10-12). Mirrors
`apps.products.models.Unit`'s exact system/tenant-custom split
(Phase 06 precedent): `tenant IS NULL` means a system-seeded method
(CASH/CARD/BANK_TRANSFER/DIGITAL_WALLET/OTHER — see
`management/commands/seed_payment_methods.py`) available to every
tenant, immutable via the API; `tenant` set means a tenant's own
custom method (e.g. "eSewa", "Khalti", "Stripe" — real provider/brand
names belong HERE, on a tenant's own method, never hard-coded into
`PaymentMethodType` itself, which stays a small, generic, globally-
reusable classification). Same reason for two partial unique
constraints instead of one plain one — Postgres treats every NULL as
distinct, so a bare `UniqueConstraint(tenant, code)` would silently
allow duplicate system method codes.

Not a `TenantOwnedModel` for the same reason `Unit`/`Role` aren't:
`tenant` here is nullable, which `TenantOwnedModel`'s FK isn't.
"""

import uuid

from django.db import models
from django.db.models.functions import Lower

from .choices import PaymentMethodType


class PaymentMethod(models.Model):
    public_id = models.UUIDField(default=uuid.uuid4, editable=False, unique=True)
    tenant = models.ForeignKey(
        "tenants.Tenant",
        null=True,
        blank=True,
        on_delete=models.CASCADE,
        related_name="custom_payment_methods",
        help_text="Null for a system method available to every tenant; set for one tenant's own custom method.",
    )
    name = models.CharField(max_length=100)
    code = models.CharField(max_length=32, help_text="Short code, e.g. 'CASH', 'ESEWA'.")
    method_type = models.CharField(max_length=20, choices=PaymentMethodType.choices, default=PaymentMethodType.OTHER)
    description = models.TextField(blank=True)
    is_active = models.BooleanField(default=True)
    requires_provider = models.BooleanField(
        default=False, help_text="Whether a PaymentProvider must be given when using this method."
    )
    is_system = models.BooleanField(default=False, help_text="True for the seeded methods — immutable via the API.")

    created_at = models.DateTimeField(auto_now_add=True)
    updated_at = models.DateTimeField(auto_now=True)

    class Meta:
        ordering = ["tenant_id", "code"]
        constraints = [
            models.UniqueConstraint(Lower("code"), condition=models.Q(tenant__isnull=True), name="unique_system_payment_method_code"),
            models.UniqueConstraint(
                Lower("code"), "tenant", condition=models.Q(tenant__isnull=False), name="unique_tenant_payment_method_code"
            ),
        ]
        indexes = [models.Index(fields=["tenant", "is_active"])]

    def __str__(self):
        return f"{self.name} ({self.code})"

    def save(self, *args, **kwargs):
        if self.code:
            self.code = self.code.strip().upper()
        super().save(*args, **kwargs)
