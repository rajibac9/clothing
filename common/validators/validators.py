"""
Shared field validators for the small set of "standard code" values that
show up on more than one model (Tenant, and now BusinessProfile/Branch
country fields) — ISO country/currency codes, IANA timezone names,
BCP-47-ish language codes. Moved here in Phase 05 when a second app
needed the country validator; Phase 01's empty placeholder for this
module was written expecting exactly this moment.

Not for one-off, model-specific validation — that stays next to the
field it validates. `validate_quantity_precision` below is the one
exception worth explaining: it was originally written inside
apps.inventory in Phase 08 (it only concerns Quantity + Unit, no
inventory-specific model), then promoted here in Phase 09 the moment a
second app (apps.suppliers, for minimum_order_quantity/order_multiple)
needed the identical rule — apps.inventory.validators re-exports it
unchanged so Phase 08's own imports and tests keep working verbatim.
"""

from decimal import Decimal
from zoneinfo import available_timezones

from django.core.exceptions import ValidationError
from django.core.validators import RegexValidator

COUNTRY_CODE_VALIDATOR = RegexValidator(
    r"^[A-Z]{2}$", "Must be a 2-letter uppercase ISO 3166-1 country code, e.g. 'NP'."
)
CURRENCY_CODE_VALIDATOR = RegexValidator(
    r"^[A-Z]{3}$", "Must be a 3-letter uppercase ISO 4217 currency code, e.g. 'NPR'."
)
LANGUAGE_CODE_VALIDATOR = RegexValidator(
    r"^[a-z]{2}(-[A-Z]{2})?$", "Must be a valid language code, e.g. 'en' or 'en-US'."
)


def validate_timezone(value):
    if value not in available_timezones():
        raise ValidationError(f"{value!r} is not a recognized IANA timezone name.")


def validate_quantity_precision(quantity, unit):
    """
    Rejects a quantity with more decimal places than its unit allows
    (Phase 08 spec section 27) — e.g. 1.25 when the unit ("PCS") is
    configured for 0 decimal places (apps.products.models.Unit.decimal_precision,
    from Phase 06). Silently allowed — no check at all — when there's no
    Unit to validate against (Phase 06 made `Product.unit` optional).

    Raises `common.exceptions.exceptions.ApplicationError` (imported
    lazily to avoid a hard dependency between this module and DRF for
    callers that never trigger it) rather than Django's own
    ValidationError, so both a direct service-layer caller and an
    HTTP-facing one see the same, already-friendly exception type.
    """
    if unit is None or quantity is None:
        return

    from common.exceptions.exceptions import ApplicationError

    quantity = Decimal(quantity).normalize()
    exponent = quantity.as_tuple().exponent
    decimal_places = -exponent if exponent < 0 else 0
    if decimal_places > unit.decimal_precision:
        raise ApplicationError(
            f"Quantity {quantity} has too many decimal places for unit '{unit.code}' "
            f"(maximum {unit.decimal_precision})."
        )
