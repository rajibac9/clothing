"""
Returns integration (Phase 20 spec sections 34-37, 55) — the ONE
function `apps.loyalty.signals` calls when a SalesReturn is COMPLETED.
Never touches `LoyaltyAccount` directly from `apps.returns` — this is
the sole entry point, called only from this app's own signal handler.

FINDING THE ORIGINAL EARN (spec section 34 — "use the original sale's
loyalty earning information, not today's rules"): looked up by the
SALE's own reference (`reference_type=SALES_ORDER, reference_id=<sales_
order.pk>`), never by re-resolving "the business's current default
program" — a program swap between the sale and the return must never
change which account/rate a reversal is computed against.

PROPORTIONAL REVERSAL (spec sections 36-37): reversal points are
computed by re-applying the ORIGINAL earn transaction's OWN effective
rate (`original_points / original_source_amount`) to this return's
`total_refund_amount`, then floored and clamped so the running total of
every reversal ever posted against this SAME original sale (across
however many separate partial returns, spec section 37) never exceeds
the original EARN's own points. `total_refund_amount` (Phase 15's own
already-computed, historical, tax-inclusive figure) is used as the
proxy for "how much of the qualifying spend this return gives back" —
a deliberate, documented simplification for Phase 20 rather than a
line-by-line qualifying-spend recomputation; it is exact whenever the
original sale had no line/header tax, which is this phase's common case.
"""

import logging
from decimal import ROUND_DOWN, Decimal

from django.db import transaction

from ..models import LoyaltyPointTransaction, PointReferenceType, PointTransactionType
from .ledger import _post_transaction, lock_account

logger = logging.getLogger("erpfornepal.loyalty")


def _find_original_earn(sales_order):
    return (
        LoyaltyPointTransaction.objects.filter(
            reference_type=PointReferenceType.SALES_ORDER,
            reference_id=str(sales_order.pk),
            transaction_type=PointTransactionType.EARN,
            loyalty_account__customer_id=sales_order.customer_id,
        )
        .select_related("loyalty_account")
        .first()
    )


def _already_reversed_points(*, account, sales_order):
    """Sum of every REVERSAL already posted for ANY return against this
    same original sale (spec section 37 — never let multiple partial
    returns collectively reverse more than was originally earned)."""
    return_ids = [str(pk) for pk in sales_order.returns.values_list("pk", flat=True)]
    if not return_ids:
        return 0
    total = LoyaltyPointTransaction.objects.filter(
        loyalty_account=account, transaction_type=PointTransactionType.REVERSAL,
        reference_type=PointReferenceType.SALES_RETURN, reference_id__in=return_ids,
    ).values_list("points", flat=True)
    return -sum(total) if total else 0


@transaction.atomic
def reverse_loyalty_for_return(sales_return):
    sales_order = sales_return.sales_order
    if sales_order.customer_id is None:
        return None

    original_earn = _find_original_earn(sales_order)
    if original_earn is None or not original_earn.source_amount:
        return None  # nothing was ever earned for this sale — nothing to reverse

    account = original_earn.loyalty_account
    already_reversed = _already_reversed_points(account=account, sales_order=sales_order)
    remaining = original_earn.points - already_reversed
    if remaining <= 0:
        return None

    rate = original_earn.points / original_earn.source_amount
    raw_reversal = (rate * sales_return.total_refund_amount).to_integral_value(rounding=ROUND_DOWN)
    reversal_points = min(int(raw_reversal), remaining)
    if reversal_points <= 0:
        return None

    locked_account = lock_account(account)
    txn = _post_transaction(
        account=locked_account,
        transaction_type=PointTransactionType.REVERSAL,
        points=-reversal_points,
        reference_type=PointReferenceType.SALES_RETURN,
        reference_id=str(sales_return.pk),
        description=f"Reversed for return {sales_return.return_number}",
        source_amount=sales_return.total_refund_amount,
    )
    logger.info(
        "loyalty.points_reversed",
        extra={"account_id": account.pk, "sales_return_id": sales_return.pk, "points": -reversal_points},
    )
    return txn
