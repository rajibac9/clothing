"""
Usage recording/reversal — the only place `PromotionUsage` rows are ever
created (Phase 19 spec sections 29-33, 66-68), called exclusively from
`signals.py` reacting to a SalesOrder reaching CONFIRMED/CANCELLED. See
that module's docstring for why firing on every `post_save` is safe.

CONCURRENCY (spec section 30, Development Rule "select_for_update, never
a bare count-then-write"): each applied promotion's row is re-fetched
with `select_for_update()` and its usage re-validated HERE, under the
lock, even though `engine.evaluate_promotions()` already checked it
moments earlier without one — two concurrent checkouts could both have
passed the unlocked pre-check. Combined with `PromotionUsage`'s own
`UniqueConstraint(promotion, sales_order)`, a usage limit of 100 can
never be oversold to 101, and the same order can never be double-counted
against the same promotion even under a retried signal.
"""

import logging
from decimal import Decimal

from django.db import transaction
from django.db.models import F
from django.utils import timezone

from ..models import ChannelScope, CouponCode, Promotion, PromotionUsage
from .engine import EligibilityLine, evaluate_promotions

logger = logging.getLogger("erpfornepal.promotions")


def _line_from_sales_order_line(line):
    return EligibilityLine(key=str(line.pk), product=line.product, variant=line.variant, quantity=line.quantity, line_subtotal=line.line_subtotal)


def _resolve_channel(sales_order):
    return ChannelScope.POS if sales_order.pos_cart.exists() else ChannelScope.SALES


@transaction.atomic
def apply_and_record_promotions_on_confirm(sales_order):
    from apps.businesses.models import BusinessProfile
    from apps.sales.models import SalesOrderLine
    from apps.sales.services.calculations import calculate_sales_order_totals

    # Idempotency guard — also what stops the recalculation `.save()` at
    # the bottom of this function from recursing forever (see module and
    # signals.py docstrings).
    if PromotionUsage.objects.filter(sales_order_id=sales_order.pk).exists():
        return

    lines = list(SalesOrderLine.objects.filter(sales_order_id=sales_order.pk).select_related("product", "variant"))
    if not lines:
        return

    business = BusinessProfile.objects.get(tenant_id=sales_order.tenant_id)
    result = evaluate_promotions(
        business=business,
        lines=[_line_from_sales_order_line(line) for line in lines],
        customer=sales_order.customer,
        branch=sales_order.branch,
        channel=_resolve_channel(sales_order),
        coupon_code=sales_order.applied_coupon_code,
        currency=sales_order.currency,
        order_subtotal=sales_order.subtotal,
    )
    if not result.applied:
        return

    lines_by_key = {str(line.pk): line for line in lines}
    recorded_any = False

    for item in result.applied:
        promo = Promotion.objects.select_for_update().get(pk=item.promotion.pk)
        if promo.usage_limit is not None and promo.usage_count >= promo.usage_limit:
            logger.info("promotions.usage_limit_reached_at_confirm", extra={"promotion_id": promo.pk, "sales_order_id": sales_order.pk})
            continue
        if promo.usage_limit_per_customer is not None and sales_order.customer_id is not None:
            used = PromotionUsage.objects.filter(promotion=promo, customer_id=sales_order.customer_id, is_reversed=False).count()
            if used >= promo.usage_limit_per_customer:
                continue

        coupon = None
        if item.coupon is not None:
            coupon = CouponCode.objects.select_for_update().get(pk=item.coupon.pk)
            if coupon.usage_limit is not None and coupon.usage_count >= coupon.usage_limit:
                continue
            if coupon.usage_limit_per_customer is not None and sales_order.customer_id is not None:
                used = PromotionUsage.objects.filter(coupon=coupon, customer_id=sales_order.customer_id, is_reversed=False).count()
                if used >= coupon.usage_limit_per_customer:
                    continue

        for key, share in item.line_discounts.items():
            line = lines_by_key.get(key)
            if line is None:
                continue
            line.discount_amount = min((line.discount_amount or Decimal("0")) + share, line.line_subtotal)
            line.line_total = line.line_subtotal - line.discount_amount + line.tax_amount
            line.save(update_fields=["discount_amount", "line_total", "updated_at"])

        if not item.line_discounts:
            sales_order.discount_amount = min((sales_order.discount_amount or Decimal("0")) + item.discount_amount, sales_order.subtotal)

        PromotionUsage.objects.create(
            business=business,
            promotion=promo,
            coupon=coupon,
            customer=sales_order.customer,
            sales_order=sales_order,
            discount_amount=item.discount_amount,
            application_level=promo.application_level,
            promotion_name_snapshot=promo.name,
            promotion_code_snapshot=promo.code,
            coupon_code_snapshot=coupon.code if coupon else "",
            promotion_type_snapshot=promo.promotion_type,
            is_override=item.is_override,
            idempotency_key=f"so:{sales_order.pk}:promo:{promo.pk}",
        )
        Promotion.objects.filter(pk=promo.pk).update(usage_count=F("usage_count") + 1)
        if coupon is not None:
            CouponCode.objects.filter(pk=coupon.pk).update(usage_count=F("usage_count") + 1)
        recorded_any = True
        logger.info(
            "promotions.usage_recorded",
            extra={"promotion_id": promo.pk, "sales_order_id": sales_order.pk, "discount_amount": str(item.discount_amount)},
        )

    if recorded_any:
        calculate_sales_order_totals(sales_order=sales_order)


@transaction.atomic
def reverse_promotion_usage_for_sales_order(sales_order):
    """Called when a CONFIRMED order carrying promotion usage is later
    CANCELLED (spec sections 54, 69) — frees the usage-limit slot back up
    without ever deleting the historical record."""
    usages = PromotionUsage.objects.select_for_update().filter(sales_order_id=sales_order.pk, is_reversed=False)
    for usage in usages:
        Promotion.objects.filter(pk=usage.promotion_id).update(usage_count=F("usage_count") - 1)
        if usage.coupon_id is not None:
            CouponCode.objects.filter(pk=usage.coupon_id).update(usage_count=F("usage_count") - 1)
        usage.is_reversed = True
        usage.reversed_at = timezone.now()
        usage.save(update_fields=["is_reversed", "reversed_at"])
        logger.info("promotions.usage_reversed", extra={"promotion_id": usage.promotion_id, "sales_order_id": sales_order.pk})
