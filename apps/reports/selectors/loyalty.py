"""
Loyalty reports (Phase 21 spec sections 59-60). Source of truth: Phase
20's own `LoyaltyAccount`/`LoyaltyPointTransaction` immutable ledger —
"Outstanding Points" is simply the live `SUM(points_balance)` projection
Phase 20's own ledger already guarantees matches the transaction
history (never independently recomputed here).
"""

from decimal import Decimal

from django.db.models import Count, Sum

from apps.loyalty.models import LoyaltyAccount, LoyaltyPointTransaction, PointTransactionType


def loyalty_summary(*, tenant, period, program=None):
    accounts = LoyaltyAccount.objects.filter(business__tenant=tenant)
    if program is not None:
        accounts = accounts.filter(program=program)

    txns = LoyaltyPointTransaction.objects.filter(business__tenant=tenant, created_at__gte=period.start_at, created_at__lt=period.end_at)
    if program is not None:
        txns = txns.filter(loyalty_account__program=program)

    earned = txns.filter(transaction_type__in=[PointTransactionType.EARN, PointTransactionType.BONUS]).aggregate(p=Sum("points"))["p"] or 0
    redeemed = -(txns.filter(transaction_type=PointTransactionType.REDEEM).aggregate(p=Sum("points"))["p"] or 0)
    expired = -(txns.filter(transaction_type=PointTransactionType.EXPIRATION).aggregate(p=Sum("points"))["p"] or 0)
    outstanding = accounts.aggregate(p=Sum("points_balance"))["p"] or 0

    top_customers = list(
        accounts.select_related("customer").order_by("-lifetime_points_earned")[:10].values(
            "customer__public_id", "customer__first_name", "customer__last_name", "customer__company_name", "lifetime_points_earned", "points_balance",
        )
    )

    return {
        "period": {"from": period.start_date, "to": period.end_date},
        "loyalty_members": accounts.count(),
        "points_earned": earned,
        "points_redeemed": redeemed,
        "points_expired": expired,
        "outstanding_points": outstanding,
        "top_loyalty_customers": [
            {
                "customer_id": row["customer__public_id"],
                "customer_name": row["customer__company_name"] or f"{row['customer__first_name']} {row['customer__last_name']}".strip(),
                "lifetime_points_earned": row["lifetime_points_earned"], "points_balance": row["points_balance"],
            }
            for row in top_customers
        ],
    }


def loyalty_tier_distribution(*, tenant, program=None):
    """Spec section 60 — never hard-codes tier names; groups by
    whatever tiers the tenant actually configured, including customers
    with NO tier yet (`current_tier__isnull=True`)."""
    accounts = LoyaltyAccount.objects.filter(business__tenant=tenant)
    if program is not None:
        accounts = accounts.filter(program=program)

    rows = list(accounts.values("current_tier__public_id", "current_tier__name").annotate(customers=Count("id")).order_by("-customers"))
    return [
        {"tier_id": row["current_tier__public_id"], "tier_name": row["current_tier__name"] or "No Tier", "customers": row["customers"]}
        for row in rows
    ]
