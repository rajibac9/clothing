"""
Decimal-safe money calculations (Phase 12 spec sections 16, 23) — the
same calculation-order convention Phase 10's Purchasing established for
its own commercial document, applied here to Sales's:

    line_subtotal = quantity x unit_price
    line_total    = line_subtotal - line.discount_amount + line.tax_amount

    so.subtotal     = SUM(line_total for every line)
    so.total_amount = so.subtotal - so.discount_amount + so.tax_amount
                        + so.shipping_amount + so.other_charges

Line-level discount_amount/tax_amount are PER-LINE adjustments already
folded into `line_total`; header-level discount_amount/tax_amount/
shipping_amount/other_charges are separate, order-wide adjustments
applied exactly once on top of the sum of already-adjusted line totals
— never a second pass over the same per-line figures. The server always
computes these; a client-supplied total is never trusted (spec section
23's own explicit instruction).
"""

from decimal import ROUND_HALF_UP, Decimal

from common.exceptions.exceptions import ApplicationError

FOUR_PLACES = Decimal("0.0001")


def _round(value):
    return Decimal(value).quantize(FOUR_PLACES, rounding=ROUND_HALF_UP)


def calculate_line_totals(*, quantity, unit_price, discount_amount=None, tax_amount=None):
    discount_amount = discount_amount or Decimal("0")
    tax_amount = tax_amount or Decimal("0")

    line_subtotal = _round(Decimal(quantity) * Decimal(unit_price))
    if discount_amount < 0:
        raise ApplicationError("discount_amount cannot be negative.")
    if tax_amount < 0:
        raise ApplicationError("tax_amount cannot be negative.")
    if discount_amount > line_subtotal:
        raise ApplicationError("discount_amount cannot exceed the line subtotal.")

    line_total = _round(line_subtotal - discount_amount + tax_amount)
    return line_subtotal, line_total


def calculate_sales_order_totals(*, sales_order, save=True):
    """Recomputes `subtotal`/`total_amount` from the order's CURRENT
    lines plus its own header-level charges — called after every line
    or header-charge change (never left for the client to compute and
    submit)."""
    lines = list(sales_order.lines.all())
    subtotal = sum((line.line_total for line in lines), Decimal("0"))

    for field in ("discount_amount", "tax_amount", "shipping_amount", "other_charges"):
        if getattr(sales_order, field) < 0:
            raise ApplicationError(f"{field} cannot be negative.")

    total_amount = _round(
        subtotal
        - sales_order.discount_amount
        + sales_order.tax_amount
        + sales_order.shipping_amount
        + sales_order.other_charges
    )

    sales_order.subtotal = _round(subtotal)
    sales_order.total_amount = total_amount
    if save:
        sales_order.save(update_fields=["subtotal", "total_amount", "updated_at"])
    return sales_order
