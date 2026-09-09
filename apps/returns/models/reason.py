"""
ReturnReason — WHY a customer is returning an item. Mirrors
`apps.products.models.Unit`/`apps.payments.models.PaymentMethod`'s exact
system/tenant-custom split: `tenant IS NULL` means one of the seeded
system reasons (see `management/commands/seed_return_reasons.py`),
available to every tenant, immutable via the API; `tenant` set means a
tenant's own custom reason. Same two-partial-unique-constraint
technique for correct NULL handling.

Deliberately its own small lookup model, not a bare `TextChoices` on
`SalesReturnLine` — Phase 15 spec explicitly names `ReturnReason` as a
model, and a real table lets a tenant add its own reasons (e.g.
"Wrong size ordered online") without a code change, exactly like
`PaymentMethod`.
"""

import uuid

from django.db import models
from django.db.models.functions import Lower


class ReturnReason(models.Model):
    public_id = models.UUIDField(default=uuid.uuid4, editable=False, unique=True)
    tenant = models.ForeignKey(
        "tenants.Tenant",
        null=True,
        blank=True,
        on_delete=models.CASCADE,
        related_name="custom_return_reasons",
        help_text="Null for a system reason available to every tenant; set for one tenant's own custom reason.",
    )
    name = models.CharField(max_length=100)
    code = models.CharField(max_length=32, help_text="Short code, e.g. 'DAMAGED', 'WRONG_ITEM'.")
    description = models.TextField(blank=True)
    is_active = models.BooleanField(default=True)
    is_system = models.BooleanField(default=False, help_text="True for the seeded reasons — immutable via the API.")

    created_at = models.DateTimeField(auto_now_add=True)
    updated_at = models.DateTimeField(auto_now=True)

    class Meta:
        ordering = ["tenant_id", "name"]
        constraints = [
            models.UniqueConstraint(Lower("code"), condition=models.Q(tenant__isnull=True), name="unique_system_return_reason_code"),
            models.UniqueConstraint(
                Lower("code"), "tenant", condition=models.Q(tenant__isnull=False), name="unique_tenant_return_reason_code"
            ),
        ]
        indexes = [models.Index(fields=["tenant", "is_active"])]

    def __str__(self):
        return f"{self.name} ({self.code})"

    def save(self, *args, **kwargs):
        if self.code:
            self.code = self.code.strip().upper()
        super().save(*args, **kwargs)
