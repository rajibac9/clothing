"""
Cart/order PREVIEW (Phase 19 spec sections 28, 42, 64) — builds
`EligibilityLine`s from raw product/variant/quantity input (no real
`SalesOrder` involved) and hands them to the same `evaluate_promotions()`
the confirm-time path uses, so a `/promotions/validate/` response is
never anything but "what would really happen" — reusing Phase 12's own
`get_effective_selling_price()` (Development Rule: reuse the existing
price calculation, never a second one) rather than trusting a
client-supplied unit price.

Read-only — never consumes usage, never touches a SalesOrder.
"""

from decimal import ROUND_HALF_UP, Decimal

from apps.sales.services.pricing import get_effective_selling_price

from .engine import EligibilityLine, evaluate_promotions

FOUR_PLACES = Decimal("0.0001")


def _round(value):
    return Decimal(value).quantize(FOUR_PLACES, rounding=ROUND_HALF_UP)


def build_preview_lines(raw_lines):
    """`raw_lines`: iterable of {product, variant, quantity} (already
    tenant-resolved by the view/resolver — never a raw client id here)."""
    lines = []
    for index, raw in enumerate(raw_lines):
        product = raw["product"]
        variant = raw.get("variant")
        quantity = Decimal(raw["quantity"])
        unit_price = get_effective_selling_price(product=product, variant=variant)
        lines.append(EligibilityLine(key=str(index), product=product, variant=variant, quantity=quantity, line_subtotal=_round(quantity * unit_price)))
    return lines


def preview_promotions(*, business, raw_lines, customer=None, branch=None, channel, coupon_code=None, currency, override_promotion_ids=None):
    lines = build_preview_lines(raw_lines)
    return evaluate_promotions(
        business=business,
        lines=lines,
        customer=customer,
        branch=branch,
        channel=channel,
        coupon_code=coupon_code,
        currency=currency,
        override_promotion_ids=override_promotion_ids,
    )
