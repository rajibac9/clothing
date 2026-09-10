"""
Automatic promotion usage recording (Phase 19 spec section 32, 66;
Development Rule 56's continuation) — wired via a Django signal on
`sales.SalesOrder` rather than editing Phase 12/13's own service files at
all, so this app stays purely ADDITIVE: nothing in Sales/POS changes to
know Promotions exists (beyond the two small, additive orchestration
parameters described in `apps.pos.services.checkout`/`apps.sales.services.
sales_orders`'s own docstrings — mirroring the precedent Phase 14 already
set adding `tenders=` to `checkout_pos_cart`).

Usage is recorded the moment a SalesOrder reaches CONFIRMED — the same
"stock is genuinely reserved, this is a real commitment" moment Phase 12
already treats as the point of no return for a DRAFT order (spec section
32: never at draft-creation/preview time). It is reversed (never deleted
— see `PromotionUsage.is_reversed`) if that same order is later
CANCELLED.

IDEMPOTENCY: `apply_and_record_promotions_on_confirm()` starts by
checking whether `PromotionUsage` rows already exist for this order and
returns immediately if so — this is what makes firing on every
`post_save` (rather than trying to detect "did status just change") safe,
mirroring `apps.accounting.signals`'s own documented reasoning exactly.
It also means the ONE recalculation `.save()` this function performs on
the same SalesOrder (to persist the discount it just computed) safely
recurses into this same receiver a second time and immediately no-ops,
rather than looping.
"""

import logging

from django.db.models.signals import post_save
from django.dispatch import receiver

logger = logging.getLogger("erpfornepal.promotions")


def _safe(fn, *, instance):
    from common.exceptions.exceptions import ApplicationError

    try:
        fn(instance)
    except ApplicationError as exc:
        logger.warning("promotions.auto_apply_skipped", extra={"reason": str(exc), "sales_order_id": instance.pk})


@receiver(post_save, sender="sales.SalesOrder")
def _on_sales_order_saved(sender, instance, **kwargs):
    from .models import PromotionUsage
    from .services.usage import apply_and_record_promotions_on_confirm, reverse_promotion_usage_for_sales_order

    if instance.status == "confirmed":
        _safe(apply_and_record_promotions_on_confirm, instance=instance)
    elif instance.status == "cancelled":
        if PromotionUsage.objects.filter(sales_order_id=instance.pk, is_reversed=False).exists():
            _safe(reverse_promotion_usage_for_sales_order, instance=instance)
