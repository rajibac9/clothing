"""
Payment aggregate service layer (spec sections 5-7, 22-25). `Payment`
is 1:1 with `SalesOrder` — `get_or_create_payment()` is the one place
that row is ever created, lazily, the first time a payment is
initiated for that order; nothing pre-creates it when the order itself
is created (an order can exist, even be fulfilled, with no payment
attempt yet — spec section 25's "these are separate state machines").
"""

import logging

from django.db import transaction

from common.exceptions.exceptions import ApplicationError

from ..models import Payment, PaymentStatus, TransactionStatus, TransactionType
from ..providers.mock import get_provider_adapter
from .transactions import create_payment_transaction, mark_transaction_success

logger = logging.getLogger("erpfornepal.payments")


def _validate_sales_order(tenant, sales_order):
    if sales_order.tenant_id != tenant.id:
        raise ApplicationError("This sales order does not belong to the current tenant.")


@transaction.atomic
def get_or_create_payment(*, tenant, sales_order, created_by=None):
    _validate_sales_order(tenant, sales_order)
    payment = Payment.objects.select_for_update().filter(sales_order=sales_order).first()
    if payment is not None:
        return payment

    payment = Payment(
        tenant=tenant,
        sales_order=sales_order,
        amount_due=sales_order.total_amount,
        currency=sales_order.currency,
        created_by=created_by,
    )
    payment.full_clean(exclude=["tenant"])
    payment.save()
    logger.info("payments.payment_created", extra={"payment_id": payment.pk, "sales_order_id": sales_order.pk})
    return payment


@transaction.atomic
def process_payment(
    *, payment, payment_method, amount, amount_tendered=None, provider=None, created_by=None, idempotency_key="", internal_reference=""
):
    """The central payment-processing service (spec section 23). CASH
    (and any method with `requires_provider=False`) processes directly
    — no provider round-trip needed. A method that DOES require a
    provider goes through `providers/mock.py`'s adapter, which always
    succeeds immediately (see that module's own docstring for why this
    is safe to keep inside one atomic block in Phase 14 specifically)."""
    txn = create_payment_transaction(
        payment=payment,
        transaction_type=TransactionType.PAYMENT,
        payment_method=payment_method,
        amount=amount,
        amount_tendered=amount_tendered,
        provider=provider,
        created_by=created_by,
        idempotency_key=idempotency_key,
        internal_reference=internal_reference,
    )
    if txn.status != TransactionStatus.PENDING:
        # An idempotent replay returned an already-decided transaction.
        return txn

    if not payment_method.requires_provider:
        return mark_transaction_success(transaction_obj=txn)

    adapter = get_provider_adapter(provider)
    result = adapter.initiate_payment(transaction_obj=txn)
    return mark_transaction_success(
        transaction_obj=txn,
        provider_transaction_id=result.get("provider_transaction_id", ""),
        provider_reference=result.get("provider_reference", ""),
    )


@transaction.atomic
def cancel_payment(*, payment):
    payment = Payment.objects.select_for_update().get(pk=payment.pk)
    if payment.amount_paid > 0:
        raise ApplicationError("Cannot cancel a payment that already has successful payment transactions.")
    if payment.status == PaymentStatus.CANCELLED:
        raise ApplicationError("This payment has already been cancelled.")
    payment.status = PaymentStatus.CANCELLED
    payment.save(update_fields=["status", "updated_at"])
    logger.info("payments.payment_cancelled", extra={"payment_id": payment.pk})
    return payment
