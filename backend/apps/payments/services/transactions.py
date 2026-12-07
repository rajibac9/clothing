"""
PaymentTransaction service layer — the ONE place a transaction is
created or its status is decided (spec sections 8, 20-21, 24, 29, 44).

OVERPAYMENT IS REJECTED, NOT ALLOWED (spec section 20 — "Prefer
rejecting overpayment in Phase 14"): `create_payment_transaction()`
computes `remaining = amount_due - amount_paid` from the LOCKED
`Payment` row and refuses a `PAYMENT`-type transaction whose amount
exceeds it. This is also the concurrency guard spec section 52 asks
for directly — locking `Payment` with `select_for_update()` before
computing `remaining` means two simultaneous payment attempts against
the same remaining balance serialize instead of racing.
"""

import logging
from decimal import Decimal

from django.db import transaction
from django.db.models import Sum
from django.utils import timezone

from common.exceptions.exceptions import ApplicationError

from ..models import Payment, PaymentMethodType, PaymentStatus, PaymentTransaction, TransactionStatus, TransactionType
from .numbering import next_transaction_number

logger = logging.getLogger("erpfornepal.payments")


def _validate_payment_method(tenant, payment_method, provider):
    if payment_method.tenant_id is not None and payment_method.tenant_id != tenant.id:
        raise ApplicationError("This payment method does not belong to the current tenant.")
    if not payment_method.is_active:
        raise ApplicationError(f"'{payment_method.name}' is not currently active.")
    if payment_method.requires_provider and provider is None:
        raise ApplicationError(f"'{payment_method.name}' requires a payment provider.")
    if provider is not None:
        if provider.tenant_id != tenant.id:
            raise ApplicationError("This payment provider does not belong to the current tenant.")
        if not provider.is_active:
            raise ApplicationError(f"'{provider.name}' is not currently active.")


def calculate_refundable_amount(transaction_obj):
    """How much of THIS specific successful PAYMENT transaction hasn't
    already been refunded (spec sections 32-33) — distinct from
    `Payment.refundable_amount`, which is the order-wide aggregate."""
    if transaction_obj.transaction_type != TransactionType.PAYMENT or transaction_obj.status != TransactionStatus.SUCCESS:
        return Decimal("0")
    refunded = transaction_obj.refunds.filter(status=TransactionStatus.SUCCESS).aggregate(total=Sum("amount"))["total"]
    return transaction_obj.amount - (refunded or Decimal("0"))


def _refresh_payment_aggregate(payment):
    successful = payment.transactions.filter(status=TransactionStatus.SUCCESS)
    amount_paid = sum((t.amount for t in successful if t.transaction_type == TransactionType.PAYMENT), Decimal("0"))
    amount_refunded = sum((t.amount for t in successful if t.transaction_type == TransactionType.REFUND), Decimal("0"))

    if amount_refunded > 0:
        status = PaymentStatus.REFUNDED if (amount_paid - amount_refunded) <= 0 else PaymentStatus.PARTIALLY_REFUNDED
    elif amount_paid <= 0:
        status = PaymentStatus.UNPAID
    elif amount_paid < payment.amount_due:
        status = PaymentStatus.PARTIALLY_PAID
    elif amount_paid == payment.amount_due:
        status = PaymentStatus.PAID
    else:
        status = PaymentStatus.OVERPAID

    payment.amount_paid = amount_paid
    payment.amount_refunded = amount_refunded
    payment.status = status
    payment.save(update_fields=["amount_paid", "amount_refunded", "status", "updated_at"])
    return payment


@transaction.atomic
def create_payment_transaction(
    *,
    payment,
    transaction_type,
    payment_method,
    amount,
    provider=None,
    amount_tendered=None,
    refund_of=None,
    refund_reason="",
    created_by=None,
    idempotency_key="",
    internal_reference="",
):
    if idempotency_key:
        existing = PaymentTransaction.objects.filter(tenant_id=payment.tenant_id, idempotency_key=idempotency_key).first()
        if existing is not None:
            return existing

    if amount <= 0:
        raise ApplicationError("Transaction amount must be greater than zero.")

    payment = Payment.objects.select_for_update().get(pk=payment.pk)
    _validate_payment_method(payment.tenant, payment_method, provider)

    if transaction_type == TransactionType.PAYMENT:
        remaining = payment.amount_due - payment.amount_paid
        if amount > remaining:
            raise ApplicationError(f"Payment amount {amount} exceeds the remaining amount due of {remaining}.")
    elif transaction_type == TransactionType.REFUND:
        if refund_of is None or refund_of.transaction_type != TransactionType.PAYMENT or refund_of.status != TransactionStatus.SUCCESS:
            raise ApplicationError("A refund must reference an existing successful payment transaction.")
        if refund_of.payment_id != payment.id:
            raise ApplicationError("This transaction does not belong to the given payment.")
        refundable = calculate_refundable_amount(refund_of)
        if amount > refundable:
            raise ApplicationError(f"Refund amount {amount} exceeds the refundable amount of {refundable}.")

    amount_tendered_value = None
    change_amount = None
    if payment_method.method_type == PaymentMethodType.CASH and transaction_type == TransactionType.PAYMENT:
        if amount_tendered is None:
            amount_tendered = amount
        if amount_tendered < amount:
            raise ApplicationError("Amount tendered cannot be less than the payment amount.")
        amount_tendered_value = amount_tendered
        change_amount = amount_tendered - amount

    txn = PaymentTransaction(
        tenant=payment.tenant,
        payment=payment,
        transaction_number=next_transaction_number(tenant=payment.tenant, transaction_type=transaction_type),
        transaction_type=transaction_type,
        payment_method=payment_method,
        provider=provider,
        amount=amount,
        currency=payment.currency,
        amount_tendered=amount_tendered_value,
        change_amount=change_amount,
        refund_of=refund_of,
        refund_reason=refund_reason,
        created_by=created_by,
        idempotency_key=idempotency_key,
        internal_reference=internal_reference,
    )
    txn.full_clean(exclude=["tenant", "transaction_number"])
    txn.save()
    logger.info("payments.transaction_created", extra={"transaction_id": txn.pk, "type": transaction_type, "amount": str(amount)})
    return txn


@transaction.atomic
def mark_transaction_success(*, transaction_obj, provider_transaction_id="", provider_reference=""):
    txn = PaymentTransaction.objects.select_for_update().get(pk=transaction_obj.pk)
    if txn.status in TransactionStatus.terminal_statuses():
        raise ApplicationError(f"This transaction is already '{txn.status}'.")

    payment = Payment.objects.select_for_update().get(pk=txn.payment_id)

    txn.status = TransactionStatus.SUCCESS
    txn.completed_at = timezone.now()
    if provider_transaction_id:
        txn.provider_transaction_id = provider_transaction_id
    if provider_reference:
        txn.provider_reference = provider_reference
    txn.save()

    _refresh_payment_aggregate(payment)
    logger.info("payments.transaction_succeeded", extra={"transaction_id": txn.pk})
    return txn


@transaction.atomic
def mark_transaction_failed(*, transaction_obj, failure_code="", failure_message=""):
    txn = PaymentTransaction.objects.select_for_update().get(pk=transaction_obj.pk)
    if txn.status in TransactionStatus.terminal_statuses():
        raise ApplicationError(f"This transaction is already '{txn.status}'.")

    txn.status = TransactionStatus.FAILED
    txn.failed_at = timezone.now()
    txn.failure_code = failure_code
    txn.failure_message = failure_message
    txn.save()
    logger.info("payments.transaction_failed", extra={"transaction_id": txn.pk, "failure_code": failure_code})
    return txn


@transaction.atomic
def cancel_transaction(*, transaction_obj):
    txn = PaymentTransaction.objects.select_for_update().get(pk=transaction_obj.pk)
    if txn.status in TransactionStatus.terminal_statuses():
        raise ApplicationError(f"This transaction is already '{txn.status}'.")
    txn.status = TransactionStatus.CANCELLED
    txn.save()
    logger.info("payments.transaction_cancelled", extra={"transaction_id": txn.pk})
    return txn
