"""
Decimal-safe money calculations (Phase 10 spec section 16). This is the
ONE place both the line-level and header-level formulas live — never
duplicated inline in a service or, worse, a serializer.

CALCULATION ORDER (documented here, per spec section 16's explicit
instruction, and in the Phase 10 report):

    line_subtotal = quantity x unit_cost
    line_total    = line_subtotal - line.discount_amount + line.tax_amount

    po.subtotal     = SUM(line_total for every line)
    po.total_amount = po.subtotal - po.discount_amount + po.tax_amount
                       + po.shipping_amount + po.other_charges

Line-level discount_amount/tax_amount are PER-LINE adjustments (e.g. an
item-specific promo or tax rate) already folded into `line_total`.
Header-level discount_amount/tax_amount/shipping_amount/other_charges
are SEPARATE, ORDER-WIDE adjustments applied exactly once on top of the
sum of already-adjusted line totals — never a second pass over the same
per-line figures. `subtotal` therefore means "the order's total goods
value after line-level adjustments, before header-level ones" — not the
raw pre-discount quantity x price sum, which is available per line as
`line_subtotal` for anyone who needs it.
"""

from decimal import ROUND_HALF_UP, Decimal

from common.exceptions.exceptions import ApplicationError

TWO_PLACES = Decimal("0.0001")


def _round(value):
    return Decimal(value).quantize(TWO_PLACES, rounding=ROUND_HALF_UP)


def calculate_line_totals(*, quantity, unit_cost, discount_amount=None, tax_amount=None):
    discount_amount = discount_amount or Decimal("0")
    tax_amount = tax_amount or Decimal("0")

    line_subtotal = _round(Decimal(quantity) * Decimal(unit_cost))
    if discount_amount < 0:
        raise ApplicationError("discount_amount cannot be negative.")
    if tax_amount < 0:
        raise ApplicationError("tax_amount cannot be negative.")
    if discount_amount > line_subtotal:
        raise ApplicationError("discount_amount cannot exceed the line subtotal.")

    line_total = _round(line_subtotal - discount_amount + tax_amount)
    return line_subtotal, line_total


def calculate_purchase_order_totals(*, purchase_order, save=True):
    """Recomputes `subtotal`/`total_amount` from the PO's CURRENT lines
    plus its own header-level charges — called after every line or
    header-charge change (never left for the client to compute and
    submit)."""
    lines = list(purchase_order.lines.all())
    subtotal = sum((line.line_total for line in lines), Decimal("0"))

    for field in ("discount_amount", "tax_amount", "shipping_amount", "other_charges"):
        if getattr(purchase_order, field) < 0:
            raise ApplicationError(f"{field} cannot be negative.")

    total_amount = _round(
        subtotal
        - purchase_order.discount_amount
        + purchase_order.tax_amount
        + purchase_order.shipping_amount
        + purchase_order.other_charges
    )

    purchase_order.subtotal = _round(subtotal)
    purchase_order.total_amount = total_amount
    if save:
        purchase_order.save(update_fields=["subtotal", "total_amount", "updated_at"])
    return purchase_order
