"""
Shared inventory validators — separate from services/ because these are
pure, stateless checks with no transaction/locking concerns of their
own, reusable from a serializer as easily as a service function.
"""

from decimal import Decimal

from common.exceptions.exceptions import ApplicationError


def validate_quantity_precision(quantity, unit):
    """
    Rejects a quantity with more decimal places than its unit allows
    (Phase 08 spec section 27) — e.g. 1.25 when the unit ("PCS") is
    configured for 0 decimal places (apps.products.models.Unit.decimal_precision,
    from Phase 06). Silently allowed — no check at all — when the item
    has no assigned Unit: Phase 06 made `Product.unit` optional, and
    there is no precision rule to enforce against a unit that doesn't
    exist.
    """
    if unit is None or quantity is None:
        return
    quantity = Decimal(quantity).normalize()
    exponent = quantity.as_tuple().exponent
    decimal_places = -exponent if exponent < 0 else 0
    if decimal_places > unit.decimal_precision:
        raise ApplicationError(
            f"Quantity {quantity} has too many decimal places for unit '{unit.code}' "
            f"(maximum {unit.decimal_precision})."
        )


def validate_positive_quantity(quantity, *, field="quantity"):
    if quantity is None or quantity <= 0:
        raise ApplicationError(f"{field} must be greater than zero.")
