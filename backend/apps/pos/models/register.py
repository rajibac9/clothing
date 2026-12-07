"""
POSRegister — a physical checkout/counter (Phase 13 spec section 6).
Inherits `apps.businesses.models.BusinessOwnedModel`, exactly like
`Branch`/`Warehouse` (Phase 05) — the spec's own suggested field list
includes both `tenant` and `business`, and this project rejects the
redundant `tenant` FK the same way it has every time this exact
tension has come up (Product, Supplier, PurchaseOrder, ...): `tenant`
is derived via `business.tenant`, never a second, independently-
settable column that could disagree with it.

`branch`/`warehouse` are both REQUIRED (not optional, unlike
`Warehouse.branch`) — a register is a physical counter that has to be
somewhere specific and has to know which stock it's selling from; spec
section 6 lists both as plain fields, not optional ones.
"""

import uuid

from django.core.exceptions import ValidationError
from django.db import models
from django.db.models.functions import Lower

from apps.businesses.models import BusinessOwnedModel


class POSRegister(BusinessOwnedModel):
    public_id = models.UUIDField(
        default=uuid.uuid4,
        editable=False,
        unique=True,
        help_text="Stable external identifier. Used in URLs instead of the internal primary key.",
    )
    branch = models.ForeignKey("branches.Branch", on_delete=models.PROTECT, related_name="pos_registers")
    warehouse = models.ForeignKey("warehouses.Warehouse", on_delete=models.PROTECT, related_name="pos_registers")

    name = models.CharField(max_length=100)
    code = models.CharField(max_length=20, help_text="Short code, unique within the business (case-insensitively), e.g. 'REG-01'.")
    description = models.TextField(blank=True)
    device_identifier = models.CharField(max_length=100, blank=True, help_text="Optional hardware/terminal identifier.")

    is_active = models.BooleanField(default=True)

    class Meta:
        ordering = ["business_id", "name"]
        constraints = [
            models.UniqueConstraint(Lower("code"), "business", name="unique_pos_register_code_per_business_ci"),
        ]
        indexes = [
            models.Index(fields=["business", "is_active"]),
            models.Index(fields=["branch"]),
            models.Index(fields=["code"]),
        ]

    def clean(self):
        super().clean()
        if self.branch_id and self.business_id and self.branch.business_id != self.business_id:
            raise ValidationError({"branch": "This branch does not belong to the same business as the register."})
        if self.warehouse_id and self.business_id and self.warehouse.business_id != self.business_id:
            raise ValidationError({"warehouse": "This warehouse does not belong to the same business as the register."})

    def __str__(self):
        return f"{self.name} ({self.code})"
