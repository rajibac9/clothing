"""
Sales/POS earning integration (Phase 20 spec sections 20-25, 54) — the
ONE function `apps.loyalty.signals` calls when a SalesOrder is
CONFIRMED. Reused identically regardless of whether the order came from
POS or plain Sales (spec section 25 — no `POSLoyalty`/`POSPoints`
anywhere), exactly mirroring how Phase 19's own promotion engine is
reached from both channels through the same signal.

QUALIFYING SPEND POLICY (spec sections 21-23, documented here because
this is the one place it's decided): `SUM(line.line_subtotal -
line.discount_amount)` across every line — the eligible MERCHANDISE
amount after discounts (Phase 19's own promotion discounts already
folded into `line.discount_amount` by the time this signal fires,
satisfying spec section 22 automatically), deliberately EXCLUDING both
line-level and header-level tax/shipping/other_charges (spec section 23
— "do not automatically award points on tax/shipping"). This is a new,
explicitly-scoped calculation Loyalty owns for its own purpose — it does
not compete with or duplicate `SalesOrder.total_amount`/`subtotal`
(Phase 12's own, different-purpose figures), it just reads already-
frozen line fields Phase 12 already computed.

DEFAULT PROGRAM RESOLUTION (spec section 7's own permitted
simplification — "Phase 20 may enforce one active default loyalty
program per business"): `default_active_program()` picks the oldest
active `LoyaltyProgram` for the business. A business is expected to keep
exactly one program active at a time; if more than one is ever active
simultaneously, this is the documented, deterministic tie-break —
Phase 20 does not implement per-sale program selection.

ROUNDING (spec section 20 — no fractional points): the raw `qualifying_
spend x points_per_currency_unit x tier_multiplier` is TRUNCATED to a
whole number of points (`int()` on a non-negative Decimal is exactly
`floor`) — a customer is never awarded partial points, and this is a
deliberate, documented rounding-down policy, never rounding up.
"""

import logging
from decimal import Decimal

from django.db import transaction
from django.utils import timezone

from ..models import LoyaltyAccount, LoyaltyAccountStatus, LoyaltyProgram, PointReferenceType, PointTransactionType
from .ledger import _post_transaction, lock_account

logger = logging.getLogger("erpfornepal.loyalty")


def default_active_program(business):
    return LoyaltyProgram.objects.filter(business=business, is_active=True).order_by("pk").first()


def calculate_qualifying_spend(lines):
    total = sum((line.line_subtotal - line.discount_amount for line in lines), Decimal("0"))
    return max(total, Decimal("0"))


def calculate_points_earned(*, program, qualifying_spend, tier=None):
    if qualifying_spend <= 0:
        return 0
    multiplier = tier.points_multiplier if tier is not None else Decimal("1")
    raw_points = qualifying_spend * program.points_per_currency_unit * multiplier
    return int(raw_points)


@transaction.atomic
def process_loyalty_for_sale(sales_order):
    """See module docstring for the full policy. A complete no-op
    (returns None) for: an anonymous sale, a business with no active
    program, or a customer not enrolled/not ACTIVE in that program —
    every one of these is an ordinary, expected outcome, never an
    error."""
    if sales_order.customer_id is None:
        return None

    from apps.businesses.models import BusinessProfile

    business = BusinessProfile.objects.get(tenant_id=sales_order.tenant_id)
    program = default_active_program(business)
    if program is None:
        return None

    account = LoyaltyAccount.objects.filter(customer_id=sales_order.customer_id, program=program).first()
    if account is None or account.status != LoyaltyAccountStatus.ACTIVE:
        return None

    lines = list(sales_order.lines.all())
    qualifying_spend = calculate_qualifying_spend(lines)
    points = calculate_points_earned(program=program, qualifying_spend=qualifying_spend, tier=account.current_tier)
    if points <= 0:
        return None

    expires_at = None
    if program.points_expiry_enabled and program.points_expiry_days:
        expires_at = timezone.now() + timezone.timedelta(days=program.points_expiry_days)

    locked_account = lock_account(account)
    txn = _post_transaction(
        account=locked_account,
        transaction_type=PointTransactionType.EARN,
        points=points,
        reference_type=PointReferenceType.SALES_ORDER,
        reference_id=str(sales_order.pk),
        description=f"Earned from sale {sales_order.order_number}",
        source_amount=qualifying_spend,
        expires_at=expires_at,
    )
    logger.info("loyalty.points_earned", extra={"account_id": account.pk, "sales_order_id": sales_order.pk, "points": points})
    return txn
