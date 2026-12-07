"""
ExpensePayee — WHO an expense is paid to (Phase 16 spec section 7).
`TenantOwnedModel` directly, mirroring `Supplier`'s own tenant-ownership
decision exactly (a `BusinessProfile` is optional, deferred paperwork,
never a prerequisite for a tenant to have a payee list).

NOT A SUPPLIER DUPLICATE (spec's own explicit warning): a rent payment
to a landlord, a government tax office, or an employee reimbursement
has no natural home in `apps.suppliers.Supplier`, which models a
PRODUCT-SOURCING vendor relationship (`SupplierProduct`, lead times,
MOQ, preferred-supplier-per-SKU) that most expense payees have no use
for at all. `ExpensePayee` is the generic superset `Expense.payee`
always points to; `Expense.supplier` is a SEPARATE, optional FK for the
one case an expense payee genuinely already exists as a full Supplier
record (e.g. paying a supplier's utility-style service invoice) — see
`models/expense.py`'s own docstring for why both fields coexist rather
than folding one into the other.
"""

import uuid

from django.db import models

from apps.tenants.models import TenantOwnedModel

from .choices import PayeeType


class ExpensePayee(TenantOwnedModel):
    public_id = models.UUIDField(default=uuid.uuid4, editable=False, unique=True)
    name = models.CharField(max_length=255)
    payee_type = models.CharField(max_length=20, choices=PayeeType.choices, default=PayeeType.OTHER)

    email = models.EmailField(blank=True)
    phone = models.CharField(max_length=30, blank=True)
    tax_number = models.CharField(max_length=100, blank=True)
    address = models.TextField(blank=True)
    notes = models.TextField(blank=True)

    is_active = models.BooleanField(default=True)

    created_at = models.DateTimeField(auto_now_add=True)
    updated_at = models.DateTimeField(auto_now=True)

    class Meta:
        ordering = ["name"]
        # No name-uniqueness constraint (deliberate) — unlike Supplier's
        # own `code`, a payee has no natural short code, and two
        # legitimately distinct payees (two employees, two branches of
        # the same utility company) can share a display name.
        indexes = [models.Index(fields=["tenant", "is_active"])]

    def __str__(self):
        return f"{self.name} ({self.payee_type})"
