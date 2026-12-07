"""
Payment/transaction numbering — reuses Phase 10's `DocumentSequence`/
`next_document_number()`, the same reuse Phase 11 (Customer) and
Phase 12 (Sales) already established. `transaction_number` prefix
depends on `transaction_type`: a `PAYMENT` transaction gets `TXN-`, a
`REFUND` transaction gets `REF-` — both are the same model
(`PaymentTransaction`), just different `document_type` sequences.
"""

from apps.purchasing.services.numbering import next_document_number


def next_payment_number(*, tenant):
    return next_document_number(tenant=tenant, document_type="payment", prefix="PAY")


def next_transaction_number(*, tenant, transaction_type):
    from ..models import TransactionType

    if transaction_type == TransactionType.REFUND:
        return next_document_number(tenant=tenant, document_type="refund_transaction", prefix="REF")
    return next_document_number(tenant=tenant, document_type="payment_transaction", prefix="TXN")
