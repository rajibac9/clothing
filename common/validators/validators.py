"""
Shared field validators for the small set of "standard code" values that
show up on more than one model (Tenant, and now BusinessProfile/Branch
country fields) — ISO country/currency codes, IANA timezone names,
BCP-47-ish language codes. Moved here in Phase 05 when a second app
needed the country validator; Phase 01's empty placeholder for this
module was written expecting exactly this moment.

Not for one-off, model-specific validation — that stays next to the
field it validates.
"""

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
