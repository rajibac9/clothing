"""
Time-based alert checks (spec sections 26, 65) — conditions with no
single triggering signal, evaluated on a schedule by
`manage.py run_periodic_alert_checks`. Each function does its own coarse
pre-filtering (using the SAME effective-rule threshold `rules.py` would
otherwise re-check), then calls `events.emit_event` per matching row so
every check still goes through the standard rule/cooldown/recipient
pipeline like a live-signal event does.

DEDUP CHOICE — `source_event_id`, day-bucketed, NOT `dedup_key`, for the
first two checks below: they re-fire every sweep for as long as the
underlying condition persists (a promotion stays "ending soon" for
several days; a coupon stays "near its limit" until raised or
deactivated), and nothing in this app ever calls `resolve_by_dedup_key`
for them. Using `dedup_key` (the ACTIVE-alert-uniqueness mechanism — see
`models.Notification`'s own docstring) would create exactly ONE alert
ever per promotion/coupon and then permanently block every later day's
reminder, since nothing would ever move that row out of ACTIVE. A
day-bucketed `source_event_id` instead gives "at most one reminder per
day per promotion/coupon" for free. `check_accounting_integrity` is the
opposite shape (a single ongoing condition a later, healthy re-check can
genuinely resolve) and uses `dedup_key` with explicit auto-resolution.
"""

from decimal import Decimal

from django.utils import timezone

from .choices import NotificationType
from .events import NotificationEvent, emit_event
from .resolvers import resolve_business
from .rules import resolve_effective_rule
from .services import resolve_by_dedup_key


def check_promotions_ending_soon(tenant):
    from apps.promotions.models import Promotion, PromotionStatus

    business = resolve_business(tenant)
    if business is None:
        return []
    rule = resolve_effective_rule(tenant=tenant, event_type=NotificationType.PROMOTION_ENDING_SOON)
    if rule is None or rule.threshold is None:
        return []
    days_before = int(rule.threshold)
    now = timezone.now()
    today = timezone.localdate()
    window_end = now + timezone.timedelta(days=days_before)

    created = []
    promotions = Promotion.objects.filter(
        business=business, status=PromotionStatus.ACTIVE, end_at__isnull=False, end_at__gt=now, end_at__lte=window_end
    )
    for promotion in promotions:
        days_left = (promotion.end_at - now).days
        event = NotificationEvent(
            notification_type=NotificationType.PROMOTION_ENDING_SOON,
            tenant=tenant,
            source_event_id=f"promotion_ending_soon:{promotion.public_id}:{today.isoformat()}",
            entity_type="PROMOTION",
            entity_id=str(promotion.public_id),
            action_type="VIEW_PROMOTION",
            context={"promotion_name": promotion.name, "end_date": promotion.end_at.date().isoformat()},
            metric_value=Decimal(days_left),
        )
        created.extend(emit_event(event))
    return created


def check_coupons_near_limit(tenant):
    from apps.promotions.models import CouponCode

    business = resolve_business(tenant)
    if business is None:
        return []
    rule = resolve_effective_rule(tenant=tenant, event_type=NotificationType.COUPON_NEAR_LIMIT)
    if rule is None or rule.threshold is None:
        return []
    today = timezone.localdate()

    created = []
    coupons = CouponCode.objects.filter(business=business, is_active=True, usage_limit__isnull=False, usage_limit__gt=0)
    for coupon in coupons:
        percent_used = (Decimal(coupon.usage_count) / Decimal(coupon.usage_limit)) * Decimal("100")
        event = NotificationEvent(
            notification_type=NotificationType.COUPON_NEAR_LIMIT,
            tenant=tenant,
            source_event_id=f"coupon_near_limit:{coupon.public_id}:{today.isoformat()}",
            entity_type="COUPON_CODE",
            entity_id=str(coupon.public_id),
            action_type="VIEW_COUPON",
            context={"coupon_code": coupon.code, "usage_count": coupon.usage_count, "usage_limit": coupon.usage_limit},
            metric_value=percent_used,
        )
        created.extend(emit_event(event))
    return created


def check_accounting_integrity(tenant):
    from apps.accounting.models import FiscalYear
    from apps.accounting.services import balance_sheet

    business = resolve_business(tenant)
    if business is None:
        return []
    current_fiscal_year = FiscalYear.objects.filter(business=business, is_current=True).first()
    if current_fiscal_year is None:
        return []

    dedup_key = f"accounting_integrity:{business.pk}"
    result = balance_sheet(business=business, as_of_date=timezone.localdate(), current_fiscal_year=current_fiscal_year)
    if result["is_balanced"]:
        resolve_by_dedup_key(tenant=tenant, dedup_key=dedup_key)  # a previously-flagged imbalance is now fixed
        return []

    event = NotificationEvent(
        notification_type=NotificationType.ACCOUNTING_INTEGRITY_ALERT,
        tenant=tenant,
        dedup_key=dedup_key,
        entity_type="BUSINESS",
        entity_id=str(tenant.public_id),
        context={
            "as_of_date": str(result["as_of_date"]),
            "currency": tenant.currency,
            "total_assets": str(result["total_assets"]),
            "total_liabilities_and_equity": str(result["total_liabilities"] + result["total_equity"]),
        },
    )
    return emit_event(event)
