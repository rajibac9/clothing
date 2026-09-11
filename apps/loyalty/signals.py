"""
Automatic loyalty earning/reversal (Phase 20 spec sections 24-25, 34-37,
54-55; Development Rule 56's continuation) — wired via Django signals on
`sales.SalesOrder`/`returns.SalesReturn` rather than editing Phase 12/13/
15's own service files at all, so this app stays purely ADDITIVE,
exactly mirroring `apps.promotions.signals`.

Earning fires the moment a SalesOrder reaches CONFIRMED — the same
"real, committed sale" moment Phase 19's own promotion usage recording
already uses (so promotion discounts are already reflected in the
order's lines by the time loyalty computes qualifying spend — see
services/earning.py). Reversal fires the moment a SalesReturn reaches
COMPLETED — the point the refund has actually been issued (Phase 15).

Both handlers are idempotent by construction (see services/ledger.py's
`UniqueConstraint` discussion) and wrapped in `_safe()` so a
misconfigured/missing loyalty setup never crashes the Sales/Returns
request that triggered it.
"""

import logging

from django.db.models.signals import post_save
from django.dispatch import receiver

logger = logging.getLogger("erpfornepal.loyalty")


def _safe(fn, *, instance):
    from common.exceptions.exceptions import ApplicationError

    try:
        fn(instance)
    except ApplicationError as exc:
        logger.warning("loyalty.auto_processing_skipped", extra={"reason": str(exc), "source": str(instance.pk)})


@receiver(post_save, sender="sales.SalesOrder")
def _on_sales_order_saved(sender, instance, **kwargs):
    from .services.earning import process_loyalty_for_sale

    if instance.status != "confirmed":
        return
    _safe(process_loyalty_for_sale, instance=instance)


@receiver(post_save, sender="returns.SalesReturn")
def _on_sales_return_saved(sender, instance, **kwargs):
    from .services.returns import reverse_loyalty_for_return

    if instance.status != "completed":
        return
    _safe(reverse_loyalty_for_return, instance=instance)
