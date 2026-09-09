"""
POSSession — one cashier's active shift on one register (Phase 13
spec section 7). Inherits `apps.tenants.models.TenantOwnedModel`
directly rather than deriving tenant through `register` alone — the
same "spans multiple independent relations" shape `PurchaseOrder`/
`SalesOrder` are already in (Development Rule 31/35): `register`
(business-owned) and `cashier` (a tenant member, not itself
tenant-owned) are two separate things a session's own `tenant` is
validated against explicitly, in the service layer, never assumed from
either FK alone.

`opening_cash`/`expected_cash`/`closing_cash`/`cash_difference` are all
`Decimal` (spec section 8 — "never use float"). `expected_cash` is
ALWAYS computed server-side at closing time (spec section 10) from
`opening_cash + cash sales + CASH_IN - CASH_OUT` — never a value the
client supplies; see `services/sessions.py:calculate_expected_cash()`.
"""

import uuid
from decimal import Decimal

from django.core.validators import MinValueValidator
from django.db import models

from apps.tenants.models import TenantOwnedModel

from .choices import POSSessionStatus


class POSSession(TenantOwnedModel):
    public_id = models.UUIDField(default=uuid.uuid4, editable=False, unique=True)
    register = models.ForeignKey("pos.POSRegister", on_delete=models.PROTECT, related_name="sessions")
    cashier = models.ForeignKey("accounts.User", on_delete=models.PROTECT, related_name="pos_sessions")
    closed_by = models.ForeignKey(
        "accounts.User", null=True, blank=True, on_delete=models.SET_NULL, related_name="+",
        help_text="Who actually closed it — may differ from the cashier (e.g. a manager closing on their behalf).",
    )

    status = models.CharField(max_length=10, choices=POSSessionStatus.choices, default=POSSessionStatus.OPEN, db_index=True)

    opened_at = models.DateTimeField(auto_now_add=True)
    closed_at = models.DateTimeField(null=True, blank=True)

    opening_cash = models.DecimalField(max_digits=14, decimal_places=4, validators=[MinValueValidator(0)])
    expected_cash = models.DecimalField(max_digits=14, decimal_places=4, null=True, blank=True)
    closing_cash = models.DecimalField(max_digits=14, decimal_places=4, null=True, blank=True, validators=[MinValueValidator(0)])
    cash_difference = models.DecimalField(max_digits=14, decimal_places=4, null=True, blank=True)

    notes = models.TextField(blank=True)

    class Meta:
        ordering = ["-opened_at"]
        constraints = [
            # "A register should normally have only one active session
            # at a time" (spec section 7) — enforced at the database
            # level, not just in the service.
            models.UniqueConstraint(
                fields=["register"], condition=models.Q(status=POSSessionStatus.OPEN), name="unique_open_session_per_register"
            ),
        ]
        indexes = [
            models.Index(fields=["tenant", "status"]),
            models.Index(fields=["register"]),
            models.Index(fields=["cashier"]),
            models.Index(fields=["opened_at"]),
        ]

    def __str__(self):
        return f"Session {self.public_id} ({self.status}) — {self.register}"

    @property
    def is_open(self):
        return self.status == POSSessionStatus.OPEN
