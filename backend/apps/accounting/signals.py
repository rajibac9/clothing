"""
Automatic posting (Phase 17 spec sections 18, 20-25) — wired via Django
signals rather than modifying Phase 08-16's own service files at all,
so this app is purely ADDITIVE: nothing in Sales/Payments/Purchasing/
Expenses/Returns changes to know accounting exists. Every receiver
below calls an idempotent `services/posting.py` function that safely
no-ops on a repeat signal (see that module's own docstring on the
`(business, source_type, source_id)` uniqueness mechanism), so firing
on every `post_save` — rather than trying to detect "did status just
change" — is deliberately simple and still perfectly safe.

Only PaymentTransaction/Expense/SalesFulfillment/SalesReturn/
GoodsReceipt are wired — the exact 5 events that cover all 6 required
source types (a PaymentTransaction's own `transaction_type` covers both
PAYMENT and REFUND in one receiver).
"""

import logging

from django.db.models.signals import post_save
from django.dispatch import receiver

logger = logging.getLogger("erpfornepal.accounting")


def _safe_post(fn, *, instance):
    """Automatic posting must never crash the operational request that
    triggered it (spec's own 'accounting must not duplicate/interfere
    with operational systems' spirit) — a misconfigured tenant (no
    account mappings set up yet) logs a warning instead of raising."""
    from common.exceptions.exceptions import ApplicationError

    try:
        fn(instance)
    except ApplicationError as exc:
        logger.warning("accounting.auto_posting_skipped", extra={"reason": str(exc), "source": str(instance.pk)})


@receiver(post_save, sender="payments.PaymentTransaction")
def _on_payment_transaction_saved(sender, instance, **kwargs):
    from apps.payments.models import TransactionStatus, TransactionType

    from .services.posting import post_payment_to_accounting, post_refund_to_accounting

    if instance.status != TransactionStatus.SUCCESS:
        return
    if instance.transaction_type == TransactionType.REFUND:
        _safe_post(post_refund_to_accounting, instance=instance)
    else:
        _safe_post(post_payment_to_accounting, instance=instance)


@receiver(post_save, sender="expenses.Expense")
def _on_expense_saved(sender, instance, **kwargs):
    from .services.posting import post_expense_to_accounting

    if instance.status != "paid":
        return
    _safe_post(post_expense_to_accounting, instance=instance)


@receiver(post_save, sender="sales.SalesFulfillment")
def _on_sales_fulfillment_saved(sender, instance, **kwargs):
    from .services.posting import post_sale_to_accounting

    if instance.status != "posted":
        return
    _safe_post(post_sale_to_accounting, instance=instance)


@receiver(post_save, sender="returns.SalesReturn")
def _on_sales_return_saved(sender, instance, **kwargs):
    from .services.posting import post_return_to_accounting

    if instance.status != "completed":
        return
    _safe_post(post_return_to_accounting, instance=instance)


@receiver(post_save, sender="purchasing.GoodsReceipt")
def _on_goods_receipt_saved(sender, instance, **kwargs):
    from .services.posting import post_purchase_to_accounting

    if instance.status != "posted":
        return
    _safe_post(post_purchase_to_accounting, instance=instance)


@receiver(post_save, sender="shipping.ShopPayout")
def _on_courier_payout_saved(sender, instance, **kwargs):
    from .services.posting import post_courier_payout_to_accounting

    _safe_post(post_courier_payout_to_accounting, instance=instance)
