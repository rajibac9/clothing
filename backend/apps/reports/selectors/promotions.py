"""
Promotion / coupon reports (Phase 21 spec sections 56-58). Source of
truth: Phase 19's own immutable `PromotionUsage` ledger — never
recomputed from `SalesOrder.discount_amount` directly, since a manual
(non-promotion) discount lives in that same field too (see Phase 19's
own documented "additive, never overwriting" design).

PROMOTION ROI (spec section 57): a plain, documented ratio —
`revenue_generated / discount_given` — NOT a claim of causal marketing
attribution (this project tracks which SALES a promotion's usage
attached to, not what the customer would have paid absent the
promotion); labeled accordingly.
"""

from decimal import Decimal

from django.db.models import Count, Sum

from apps.promotions.models import PromotionUsage

from ..dates import safe_divide


def _usage(tenant, period):
    return PromotionUsage.objects.filter(business__tenant=tenant, is_reversed=False, used_at__gte=period.start_at, used_at__lt=period.end_at)


def promotion_report(*, tenant, period):
    usage = _usage(tenant, period)
    rows = list(
        usage.values("promotion__public_id", "promotion_name_snapshot")
        .annotate(uses=Count("id"), discount_given=Sum("discount_amount"), revenue=Sum("sales_order__total_amount"), customers=Count("customer", distinct=True))
        .order_by("-discount_given")
    )
    results = []
    for row in rows:
        discount_given = row["discount_given"] or Decimal("0")
        revenue = row["revenue"] or Decimal("0")
        results.append({
            "promotion_id": row["promotion__public_id"], "promotion_name": row["promotion_name_snapshot"],
            "uses": row["uses"], "discount_given": discount_given, "sales_generated": revenue,
            "revenue": revenue, "customers": row["customers"],
            "roi": safe_divide(revenue, discount_given, places="0.01"),
        })
    return results


def coupon_report(*, tenant, period):
    usage = _usage(tenant, period).exclude(coupon__isnull=True)
    rows = list(
        usage.values("coupon__public_id", "coupon_code_snapshot")
        .annotate(uses=Count("id"), discount=Sum("discount_amount"), sales=Sum("sales_order__total_amount"), customers=Count("customer", distinct=True))
        .order_by("-uses")
    )
    return [
        {
            "coupon_id": row["coupon__public_id"], "coupon_code": row["coupon_code_snapshot"],
            "uses": row["uses"], "discount": row["discount"] or Decimal("0"),
            "sales": row["sales"] or Decimal("0"), "customers": row["customers"],
        }
        for row in rows
    ]
