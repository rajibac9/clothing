"""
Shared inventory validators — separate from services/ because these are
pure, stateless checks with no transaction/locking concerns of their
own, reusable from a serializer as easily as a service function.

`validate_quantity_precision` moved to `common.validators` in Phase 09
the moment apps.suppliers needed the identical rule for
minimum_order_quantity/order_multiple — it never had any real
inventory-specific coupling (only Decimal + Unit). Re-exported here
unchanged so every existing import in this app (and its tests) keeps
working verbatim.
"""

from common.exceptions.exceptions import ApplicationError
from common.validators import validate_quantity_precision  # noqa: F401 — re-exported, see module docstring


def validate_positive_quantity(quantity, *, field="quantity"):
    if quantity is None or quantity <= 0:
        raise ApplicationError(f"{field} must be greater than zero.")
