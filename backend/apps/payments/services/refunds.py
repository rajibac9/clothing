"""
Refund service layer (spec sections 32-34). A refund is a
`PaymentTransaction` with `transaction_type=REFUND` — never a separate
`Refund` model (see `models/transaction.py`'s own docstring). Kept as
its own service module purely for readability/discoverability, matching
the suggested `services/refunds.py` file — everything here is a thin,
refund-flavored wrapper around `services/transactions.py`'s own
generic transaction machinery.
"""

import logging

from django.db import transaction

from common.exceptions.exceptions import ApplicationError

from ..models import TransactionStatus, TransactionType
from ..providers.mock import get_provider_adapter
from .transactions import create_payment_transaction, mark_transaction_success

logger = logging.getLogger("erpfornepal.payments")


@transaction.atomic
def create_refund(*, original_transaction, amount, reason="", created_by=None, idempotency_key=""):
    if original_transaction.transaction_type != TransactionType.PAYMENT or original_transaction.status != TransactionStatus.SUCCESS:
        raise ApplicationError("Only a successful payment transaction can be refunded.")

    refund_txn = create_payment_transaction(
        payment=original_transaction.payment,
        transaction_type=TransactionType.REFUND,
        payment_method=original_transaction.payment_method,
        provider=original_transaction.provider,
        amount=amount,
        refund_of=original_transaction,
        refund_reason=reason,
        created_by=created_by,
        idempotency_key=idempotency_key,
    )
    logger.info("payments.refund_created", extra={"transaction_id": refund_txn.pk, "original_transaction_id": original_transaction.pk})
    return refund_txn


@transaction.atomic
def process_refund(*, refund_transaction):
    if refund_transaction.status != TransactionStatus.PENDING:
        # An idempotent replay (create_refund() already returned a
        # decided transaction) or an attempt to re-process one.
        return refund_transaction

    if not refund_transaction.payment_method.requires_provider:
        return mark_transaction_success(transaction_obj=refund_transaction)

    adapter = get_provider_adapter(refund_transaction.provider)
    result = adapter.refund_payment(transaction_obj=refund_transaction)
    return mark_transaction_success(
        transaction_obj=refund_transaction,
        provider_transaction_id=result.get("provider_transaction_id", ""),
        provider_reference=result.get("provider_reference", ""),
    )
