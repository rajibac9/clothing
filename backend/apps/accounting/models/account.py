"""
Account — the Chart of Accounts (Phase 17 spec sections 5-8).

BUSINESS OWNERSHIP: inherits `apps.businesses.models.BusinessOwnedModel`
directly, the same Development Rule 53 exception `Expense`/
`RecurringExpenseTemplate` (Phase 16) already established — a Chart of
Accounts is fundamentally organized per-business (spec section 19: "This
allows different businesses to use different Charts of Accounts"), and
`FiscalYear`/`JournalEntry` (this same app) need a real `business`
column for their own dimension validation anyway.

NORMAL BALANCE IS DERIVED, NEVER CLIENT-SET (spec section 7): computed
from `account_type` in `services/accounts.py:create_account()` —
ASSET/EXPENSE -> DEBIT, LIABILITY/EQUITY/REVENUE -> CREDIT. Stored as
a real column (not a property) so `JournalEntryLine` validation and
every report can query it directly without re-deriving it from
`account_type` every time.

HEADER VS POSTING ACCOUNTS (spec section 8): `allow_posting=False`
marks an organizational/header account ("1000 Assets") that exists only
to group its children — `services/journal.py` rejects any
`JournalEntryLine` against a non-posting account. Demoting a posting
account to non-posting is rejected once it already has ANY journal
lines (see `services/accounts.py:update_account()`).

REFERENCED ACCOUNTS ARE NEVER HARD-DELETED (spec section 6): every FK
to Account elsewhere in this app uses `on_delete=PROTECT`;
`deactivate_account()` (not delete) is the only way to retire one.
"""

import uuid

from django.core.exceptions import ValidationError
from django.db import models
from django.db.models.functions import Lower

from apps.businesses.models import BusinessOwnedModel

from .choices import AccountType, NormalBalance


class Account(BusinessOwnedModel):
    public_id = models.UUIDField(default=uuid.uuid4, editable=False, unique=True)

    code = models.CharField(max_length=20, help_text="Short code, unique within the business, e.g. '1110'.")
    name = models.CharField(max_length=150)
    account_type = models.CharField(max_length=10, choices=AccountType.choices, db_index=True)
    normal_balance = models.CharField(max_length=6, choices=NormalBalance.choices, editable=False)
    parent = models.ForeignKey(
        "self", null=True, blank=True, on_delete=models.PROTECT, related_name="children",
        help_text="Optional parent for hierarchy (spec section 6) — must belong to the same business.",
    )
    description = models.TextField(blank=True)

    is_system = models.BooleanField(default=False, help_text="True for a seeded default account — see management/commands/seed_default_accounts.py.")
    is_active = models.BooleanField(default=True)
    allow_posting = models.BooleanField(default=True, help_text="False for an organizational/header account — never a JournalEntryLine target.")

    created_at = models.DateTimeField(auto_now_add=True)
    updated_at = models.DateTimeField(auto_now=True)

    class Meta:
        ordering = ["code"]
        constraints = [
            models.UniqueConstraint(Lower("code"), "business", name="unique_account_code_per_business"),
        ]
        indexes = [
            models.Index(fields=["business", "account_type"]),
            models.Index(fields=["business", "is_active"]),
            models.Index(fields=["parent"]),
        ]

    def __str__(self):
        return f"{self.code} {self.name}"

    def clean(self):
        super().clean()
        if self.parent_id and self.pk and self.parent_id == self.pk:
            raise ValidationError({"parent": "An account cannot be its own parent."})
