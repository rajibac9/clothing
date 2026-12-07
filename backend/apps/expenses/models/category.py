"""
ExpenseCategory — a tenant's own expense taxonomy (Phase 16 spec
section 6). Deliberately NO system/tenant-custom split (unlike
`PaymentMethod`/`ReturnReason`) — the spec's own suggested field list
has no `is_system` field, and its own central rule ("DO NOT hard-code
fashion, grocery, electronics... into the core architecture") argues
against shipping an opinionated universal default set: "Rent",
"Electricity", etc. are explicitly given as EXAMPLES only, not a
mandated seed list. Every category here is tenant-created,
`TenantOwnedModel` directly — a business doesn't need a `BusinessProfile`
to exist first to plan its expense taxonomy, mirroring why
Customer/Supplier reject a `business` FK.

HIERARCHY: `parent` is self-referential and optional (spec: "Optional
hierarchical categories"). Circular parent relationships are rejected
in the service layer (`services/categories.py`) by walking the
ancestor chain before saving — the same "walk the chain, reject a
cycle" shape as any tree-structured lookup, done here rather than left
to an unbounded recursive CTE.

REFERENCED-CATEGORY PROTECTION: `expense_set` uses `on_delete=PROTECT`
(via `Expense.category`) — an in-use category can never be hard-deleted;
`deactivate_category()` (not delete) is the only way to retire one,
exactly like every other tenant-lookup model in this project
(PaymentMethod, ReturnReason, Unit). An inactive category is rejected
for NEW expenses in `services/expenses.py`, but every EXISTING expense
keeps showing its category untouched (spec: "existing expenses retain
their category history").
"""

import uuid

from django.core.exceptions import ValidationError
from django.db import models
from django.db.models.functions import Lower

from apps.tenants.models import TenantOwnedModel


class ExpenseCategory(TenantOwnedModel):
    public_id = models.UUIDField(default=uuid.uuid4, editable=False, unique=True)
    name = models.CharField(max_length=100)
    code = models.CharField(max_length=32, help_text="Short code, unique within the tenant (case-insensitively).")
    description = models.TextField(blank=True)
    parent = models.ForeignKey(
        "self", null=True, blank=True, on_delete=models.PROTECT, related_name="children",
        help_text="Optional parent category — a tenant's own taxonomy, never a fixed industry hierarchy.",
    )
    is_active = models.BooleanField(default=True)
    sort_order = models.PositiveIntegerField(default=0)

    created_at = models.DateTimeField(auto_now_add=True)
    updated_at = models.DateTimeField(auto_now=True)

    class Meta:
        ordering = ["sort_order", "name"]
        constraints = [
            models.UniqueConstraint(Lower("code"), "tenant", name="unique_expense_category_code_per_tenant"),
        ]
        indexes = [
            models.Index(fields=["tenant", "is_active"]),
            models.Index(fields=["parent"]),
        ]

    def __str__(self):
        return f"{self.name} ({self.code})"

    def save(self, *args, **kwargs):
        if self.code:
            self.code = self.code.strip().upper()
        super().save(*args, **kwargs)

    def clean(self):
        super().clean()
        if self.parent_id and self.pk and self.parent_id == self.pk:
            raise ValidationError({"parent": "A category cannot be its own parent."})
