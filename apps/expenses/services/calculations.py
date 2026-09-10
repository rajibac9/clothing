"""
Decimal-safe money calculation (Phase 16 spec section 14) — the same
calculation-order convention Phase 10/12's own commercial documents
established:

    total_amount = subtotal + tax_amount

Simpler than Purchasing/Sales (no per-line discount/tax split to fold
in first — an Expense has no lines) but the same non-negotiable rule:
the server always computes `total_amount`, a client-supplied total is
never trusted (spec section 14's own explicit instruction).
"""

from decimal import ROUND_HALF_UP, Decimal

from common.exceptions.exceptions import ApplicationError

FOUR_PLACES = Decimal("0.0001")


def _round(value):
    return Decimal(value).quantize(FOUR_PLACES, rounding=ROUND_HALF_UP)


def calculate_expense_totals(*, subtotal, tax_amount=None):
    subtotal = Decimal(subtotal)
    tax_amount = Decimal(tax_amount) if tax_amount is not None else Decimal("0")

    if subtotal < 0:
        raise ApplicationError("subtotal cannot be negative.")
    if tax_amount < 0:
        raise ApplicationError("tax_amount cannot be negative.")

    total_amount = _round(subtotal + tax_amount)
    return _round(subtotal), _round(tax_amount), total_amount
