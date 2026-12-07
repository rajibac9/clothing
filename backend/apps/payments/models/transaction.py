"""
PaymentTransaction — an actual attempt/movement of money (spec section
3). Inherits `apps.tenants.models.TenantOwnedModel` directly rather
than deriving tenant through `payment` — the same reasoning Phase 08's
`StockMovement` already established for a high-volume, append-only
ledger table meant to be queried directly and often: a direct, indexed
`tenant` column beats a `payment__sales_order__tenant` join on every
such query.

A REFUND IS THIS SAME MODEL, `transaction_type=REFUND`, never a
separate `Refund` model (spec sections 3, 32-33) — `refund_of` points
back at the original `PAYMENT`-type transaction it refunds;
`refund_reason` is blank for an ordinary payment.

IMMUTABILITY (spec section 44): once a transaction reaches a TERMINAL
status (`SUCCESS`/`FAILED`/`CANCELLED`), `save()` refuses to change its
status again, and refuses to change `amount`/`currency` once it has
ever been `SUCCESS` — but a fresh `PENDING` row genuinely needs to
transition to a terminal status exactly once, so this isn't the
StockMovement-style "no update at all" rule; it's "no further change
once decided." A correction after that point is a brand-new
transaction (a retry, or a refund), never an edit of this one.
"""

import uuid
from decimal import Decimal

from django.core.validators import MinValueValidator
from django.db import models

from common.exceptions.exceptions import ApplicationError
from common.validators import CURRENCY_CODE_VALIDATOR

from apps.tenants.models import TenantOwnedModel

from .choices import TransactionStatus, TransactionType


class PaymentTransaction(TenantOwnedModel):
    public_id = models.UUIDField(default=uuid.uuid4, editable=False, unique=True)
    payment = models.ForeignKey("payments.Payment", on_delete=models.PROTECT, related_name="transactions")

    transaction_number = models.CharField(max_length=32, editable=False)
    transaction_type = models.CharField(max_length=10, choices=TransactionType.choices, default=TransactionType.PAYMENT, db_index=True)

    payment_method = models.ForeignKey("payments.PaymentMethod", on_delete=models.PROTECT, related_name="transactions")
    provider = models.ForeignKey(
        "payments.PaymentProvider", null=True, blank=True, on_delete=models.PROTECT, related_name="transactions"
    )

    amount = models.DecimalField(max_digits=14, decimal_places=4, validators=[MinValueValidator(Decimal("0.0001"))])
    currency = models.CharField(max_length=3, validators=[CURRENCY_CODE_VALIDATOR])
    status = models.CharField(max_length=20, choices=TransactionStatus.choices, default=TransactionStatus.PENDING, db_index=True)

    # Cash-specific (spec sections 15-16) — blank/null for every other method.
    amount_tendered = models.DecimalField(max_digits=14, decimal_places=4, null=True, blank=True, validators=[MinValueValidator(0)])
    change_amount = models.DecimalField(max_digits=14, decimal_places=4, null=True, blank=True, validators=[MinValueValidator(0)])

    # Provider/reconciliation references (spec section 30) — the
    # INTERNAL `transaction_number` (above) is always the primary
    # identifier; these are never relied on as the only one.
    provider_transaction_id = models.CharField(max_length=255, blank=True)
    provider_reference = models.CharField(max_length=255, blank=True)
    internal_reference = models.CharField(max_length=255, blank=True, help_text="e.g. the originating POSCart's public_id.")

    failure_code = models.CharField(max_length=100, blank=True)
    failure_message = models.CharField(max_length=500, blank=True)

    # Refund-specific (spec sections 32-33) — blank for a PAYMENT-type row.
    refund_of = models.ForeignKey(
        "self", null=True, blank=True, on_delete=models.PROTECT, related_name="refunds",
        limit_choices_to={"transaction_type": TransactionType.PAYMENT},
    )
    refund_reason = models.CharField(max_length=255, blank=True)

    initiated_at = models.DateTimeField(auto_now_add=True)
    completed_at = models.DateTimeField(null=True, blank=True)
    failed_at = models.DateTimeField(null=True, blank=True)

    created_by = models.ForeignKey("accounts.User", null=True, blank=True, on_delete=models.SET_NULL, related_name="+")

    # Idempotency (spec section 29) — same pattern as every prior
    # phase's own idempotency_key field.
    idempotency_key = models.CharField(max_length=100, blank=True)

    updated_at = models.DateTimeField(auto_now=True)

    class Meta:
        ordering = ["-initiated_at"]
        constraints = [
            models.UniqueConstraint(fields=["tenant", "transaction_number"], name="unique_txn_number_per_tenant"),
            models.UniqueConstraint(
                fields=["tenant", "idempotency_key"],
                condition=models.Q(idempotency_key__gt=""),
                name="unique_payment_txn_idempotency_key_per_tenant",
            ),
        ]
        indexes = [
            models.Index(fields=["tenant", "status"]),
            models.Index(fields=["transaction_number"]),
            models.Index(fields=["payment"]),
            models.Index(fields=["transaction_type"]),
            models.Index(fields=["initiated_at"]),
        ]

    def __str__(self):
        return f"{self.transaction_number} ({self.transaction_type}, {self.status})"

    def save(self, *args, **kwargs):
        if self.pk is not None:
            previous = PaymentTransaction.objects.filter(pk=self.pk).values("status", "amount", "currency").first()
            if previous is not None:
                if previous["status"] in TransactionStatus.terminal_statuses() and previous["status"] != self.status:
                    raise ApplicationError(
                        f"Cannot change a '{previous['status']}' transaction's status — create a new transaction instead."
                    )
                if previous["status"] == TransactionStatus.SUCCESS and (
                    previous["amount"] != self.amount or previous["currency"] != self.currency
                ):
                    raise ApplicationError("Cannot modify the amount/currency of a successful payment transaction.")
        super().save(*args, **kwargs)

    def delete(self, *args, **kwargs):
        raise ApplicationError("Payment transactions can never be deleted — history is permanent.")
