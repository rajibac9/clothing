"""
LoyaltyAccount (Phase 20 spec sections 8-11, 18-19). The membership
linking one `Customer` (Phase 11, reused directly — never a duplicate
`LoyaltyCustomer`) to one `LoyaltyProgram`. Extends `BusinessOwnedModel`
directly (Development Rule 53's continuation, per the spec's own
explicit field list) — `customer` stays the reference to Phase 11's own
tenant-owned model, validated against this account's business.tenant in
the service layer (Development Rule 12), never re-derived.

`points_balance`/`lifetime_points_earned`/`lifetime_points_redeemed` are
STORED PROJECTIONS, never the source of truth — `LoyaltyPointTransaction`
(the ledger) is (spec section 18). They exist purely so a dashboard/API
read doesn't need to aggregate the entire ledger on every request; every
write to them happens exclusively inside `services/ledger.py`'s single
`_post_transaction()` helper, under a row lock, in the same transaction
as the ledger row that justifies the change — see that module's own
docstring for the reconciliation guarantee this implies.

NO DIRECT BALANCE MUTATION THROUGH THE ORDINARY API (spec section 18):
the serializer exposing this model for update never includes
`points_balance`/`lifetime_points_earned`/`lifetime_points_redeemed`/
`current_tier` as writable fields — see `serializers/account.py`.
"""

import uuid

from django.core.validators import MinValueValidator
from django.db import models

from apps.businesses.models import BusinessOwnedModel

from .choices import LoyaltyAccountStatus


class LoyaltyAccount(BusinessOwnedModel):
    public_id = models.UUIDField(default=uuid.uuid4, editable=False, unique=True)
    customer = models.ForeignKey("customers.Customer", on_delete=models.PROTECT, related_name="loyalty_accounts")
    program = models.ForeignKey("loyalty.LoyaltyProgram", on_delete=models.PROTECT, related_name="accounts")

    account_number = models.CharField(max_length=32, editable=False, help_text="Server-generated (see services/numbering.py).")
    status = models.CharField(max_length=10, choices=LoyaltyAccountStatus.choices, default=LoyaltyAccountStatus.ACTIVE, db_index=True)

    current_tier = models.ForeignKey(
        "loyalty.LoyaltyTier", null=True, blank=True, on_delete=models.PROTECT, related_name="accounts",
        help_text="Null until the account's lifetime points reach the lowest configured tier's threshold.",
    )

    points_balance = models.PositiveIntegerField(default=0, editable=False)
    lifetime_points_earned = models.PositiveIntegerField(default=0, editable=False)
    lifetime_points_redeemed = models.PositiveIntegerField(default=0, editable=False)

    joined_at = models.DateTimeField(auto_now_add=True)
    last_activity_at = models.DateTimeField(null=True, blank=True)

    created_by = models.ForeignKey("accounts.User", null=True, blank=True, on_delete=models.SET_NULL, related_name="+")

    class Meta:
        ordering = ["-created_at"]
        constraints = [
            models.UniqueConstraint(fields=["business", "account_number"], name="unique_loyalty_account_number_per_business"),
            # Spec section 59: "customer + program loyalty account unique" — one membership per program.
            models.UniqueConstraint(fields=["customer", "program"], name="unique_loyalty_account_per_customer_program"),
            models.CheckConstraint(condition=models.Q(points_balance__gte=0), name="loyalty_account_balance_non_negative"),
        ]
        indexes = [
            models.Index(fields=["business", "status"]),
            models.Index(fields=["account_number"]),
            models.Index(fields=["customer"]),
            models.Index(fields=["current_tier"]),
        ]

    def __str__(self):
        return f"{self.account_number} ({self.customer_id})"

    @property
    def is_active(self):
        return self.status == LoyaltyAccountStatus.ACTIVE
