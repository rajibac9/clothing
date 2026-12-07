"""
Customer-specific validation helpers.

PHONE NORMALIZATION (spec section 9): "use a mature phone-number
validation/normalization library if appropriate and compatible with the
project." No such library (e.g. `phonenumbers`) is in
`requirements/base.txt`, and adding a new third-party dependency for one
field is a bigger call than this phase warrants — especially since full
E.164 validation needs a reliable country context this project doesn't
carry per-phone-number today. `normalize_phone()` is intentionally
lightweight: strip everything but digits and a leading `+`, purely so
`find_possible_duplicate_customers()` (services/duplicate_detection.py)
can reliably match "+977 984-123-4567" against "9841234567" as the same
number. It never rejects a phone number as "invalid" — phone is always
stored as the string the caller gave it (spec section 9: "must remain
strings"), never reformatted in the database itself.
"""

import re

from common.exceptions.exceptions import ApplicationError

from .models import CustomerType


def normalize_phone(raw):
    if not raw:
        return ""
    raw = raw.strip()
    plus = "+" if raw.startswith("+") else ""
    digits = re.sub(r"\D", "", raw)
    return plus + digits


def validate_customer_name(*, customer_type, first_name="", last_name="", company_name=""):
    """Mirrors Customer.clean() so a service-layer caller sees a clean
    ApplicationError before ever reaching full_clean() (Development Rule
    34's reasoning — full_clean() raises Django's own ValidationError,
    which only becomes a friendly 400 through the DRF/HTTP boundary).
    Deliberately does NOT require both first AND last name for an
    individual (spec section 7: "avoid unnecessarily requiring both...
    do not hard-code culturally narrow naming assumptions") — many
    naming conventions use a single name.
    """
    if customer_type == CustomerType.INDIVIDUAL and not (first_name or last_name):
        raise ApplicationError("An individual customer needs at least a first or last name.")
    if customer_type == CustomerType.BUSINESS and not company_name:
        raise ApplicationError("A business customer needs a company name.")
