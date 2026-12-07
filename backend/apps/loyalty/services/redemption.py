"""
Points redemption (Phase 20 spec sections 26-32). Loyalty computes and
validates the redemption's CURRENCY VALUE and posts the ledger
transaction; applying that value onto a SalesOrder/POSCart's own
existing `discount_amount` field remains the CALLER's job — exactly the
same already-permission-gated manual-discount mechanism Phase 12/13
already have (`sales.order.override_price`/`pos.discount.apply`), never
a new automatic signal-driven total-rewriting mechanism the way Phase
19's promotion discount is. This is a deliberate integration-boundary
choice: it keeps redemption simple (spec section 31's own "do not build
a complex point-reservation subsystem unless required") and avoids two
independent confirm-time signals (this app's and apps.promotions')
racing to rewrite the same `SalesOrder.discount_amount` field.

NEVER TRUST A CLIENT-SUPPLIED REDEMPTION VALUE (spec section 30): the
caller supplies `points` (an integer); the currency value is always
computed here from the program's own `redemption_value_per_point`,
never accepted as an amount from the request.
"""

from decimal import ROUND_HALF_UP, Decimal

from django.db import transaction

from common.exceptions.exceptions import ApplicationError

from ..models import LoyaltyAccountStatus, PointReferenceType, PointTransactionType
from .ledger import _post_transaction, lock_account

FOUR_PLACES = Decimal("0.0001")


def calculate_redemption_value(*, program, points):
    if points <= 0:
        return Decimal("0")
    return (Decimal(points) * program.redemption_value_per_point).quantize(FOUR_PLACES, rounding=ROUND_HALF_UP)


def validate_redemption(*, account, program, points, order_qualifying_spend=None):
    if account.program_id != program.pk:
        raise ApplicationError("This account does not belong to the given loyalty program.")
    if account.status != LoyaltyAccountStatus.ACTIVE:
        raise ApplicationError(f"Cannot redeem points on a '{account.status}' loyalty account.")
    if not program.is_active:
        raise ApplicationError("This loyalty program is not active.")
    if points <= 0:
        raise ApplicationError("Points to redeem must be a positive whole number.")
    if points > account.points_balance:
        raise ApplicationError("Insufficient points balance for this redemption.")
    if program.minimum_points_to_redeem and points < program.minimum_points_to_redeem:
        raise ApplicationError(f"A minimum of {program.minimum_points_to_redeem} points is required to redeem.")

    redemption_value = calculate_redemption_value(program=program, points=points)
    if program.maximum_redemption_percent is not None and order_qualifying_spend is not None and order_qualifying_spend > 0:
        max_value = (order_qualifying_spend * program.maximum_redemption_percent / Decimal("100")).quantize(FOUR_PLACES, rounding=ROUND_HALF_UP)
        if redemption_value > max_value:
            raise ApplicationError(
                f"This redemption's value ({redemption_value}) exceeds the maximum allowed "
                f"({program.maximum_redemption_percent}% of qualifying spend = {max_value})."
            )
    return redemption_value


@transaction.atomic
def redeem_points(*, account, program, points, sales_order=None, order_qualifying_spend=None, description="", actor=None):
    redemption_value = validate_redemption(account=account, program=program, points=points, order_qualifying_spend=order_qualifying_spend)

    reference_type = PointReferenceType.SALES_ORDER if sales_order is not None else ""
    reference_id = str(sales_order.pk) if sales_order is not None else ""

    locked_account = lock_account(account)
    # Re-validate under the lock — the unlocked check above is only a
    # fast, friendly pre-check; this is the authoritative one (spec
    # section 32's concurrency requirement).
    validate_redemption(account=locked_account, program=program, points=points, order_qualifying_spend=order_qualifying_spend)

    txn = _post_transaction(
        account=locked_account,
        transaction_type=PointTransactionType.REDEEM,
        points=-points,
        reference_type=reference_type,
        reference_id=reference_id,
        description=description or f"Redeemed {points} points",
        created_by=actor,
    )
    return txn, redemption_value
