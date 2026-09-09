"""
PaymentProvider — WHO processes a payment (spec section 10, 13), kept
strictly separate from `PaymentMethod` (HOW). `provider_type` is a
plain, tenant-defined string (e.g. "stripe", "khalti", "manual") —
deliberately NOT an enum, since the whole point is that providers are
open-ended and tenant-configurable (spec section 10: "Do not hard-code
payment providers into the core payment model").

`configuration_reference` is a REFERENCE ONLY — e.g. a key name into an
external secrets manager or environment variable, never the secret
itself (spec section 13: "Never store... API secret... in plaintext in
the database... provider configuration should be a secure reference/
placeholder"). Nothing in this app ever reads it as a credential; it
exists purely so a future real integration knows WHERE to look up the
actual secret, outside this database entirely.
"""

import uuid

from django.db.models.functions import Lower
from django.db import models

from apps.tenants.models import TenantOwnedModel


class PaymentProvider(TenantOwnedModel):
    public_id = models.UUIDField(default=uuid.uuid4, editable=False, unique=True)
    name = models.CharField(max_length=100)
    code = models.CharField(max_length=32, help_text="Short code, unique within the tenant (case-insensitively), e.g. 'STRIPE'.")
    provider_type = models.CharField(max_length=50, blank=True, help_text="Free-text classification, e.g. 'gateway', 'manual'.")
    configuration_reference = models.CharField(
        max_length=255, blank=True, help_text="A reference/key into external secret storage — NEVER an actual secret value."
    )
    is_active = models.BooleanField(default=True)

    class Meta:
        ordering = ["tenant_id", "name"]
        constraints = [
            models.UniqueConstraint(Lower("code"), "tenant", name="unique_payment_provider_code_per_tenant_ci"),
        ]
        indexes = [models.Index(fields=["tenant", "is_active"])]

    def __str__(self):
        return f"{self.name} ({self.code})"

    def save(self, *args, **kwargs):
        if self.code:
            self.code = self.code.strip().upper()
        super().save(*args, **kwargs)
