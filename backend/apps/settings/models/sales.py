"""
SalesSettings (spec sections 22-24). ONE row per business.

`allow_negative_stock_sale` is deliberately NOT a field here — that's
`apps.inventory.models.InventorySettings.default_allow_negative_stock`
(Phase 08), already the single source of truth every stock-changing
operation consults; duplicating it here would create exactly the "two
competing settings for the same behavior" spec section 2/98 warns
against. `services.get_sales_settings_view` includes Inventory's own
value in the composed response so a frontend still sees it under the
"Sales" section without this app owning a second copy.

`max_discount_percent`/`discount_approval_threshold_percent` are stored
and VALIDATED (spec section 60) but NOT enforced against a real sale by
this phase — spec section 31's own "do not implement a complete
workflow engine unless already planned" applies equally to sales
discount approval, which has no existing workflow to hook into (Phase
12's `SalesOrderLine.discount_amount` is a plain field with no cap
today). Documented explicitly, not silently half-built — see
docs/settings/SALES_SETTINGS.md.
"""

from decimal import Decimal

from django.core.validators import MaxValueValidator, MinValueValidator
from django.db import models

from apps.businesses.models import BusinessOwnedModel


class SalesSettings(BusinessOwnedModel):
    default_customer = models.ForeignKey("customers.Customer", null=True, blank=True, on_delete=models.SET_NULL, related_name="+")
    require_customer = models.BooleanField(default=False)
    require_salesperson = models.BooleanField(default=False)
    allow_line_discount = models.BooleanField(default=True)
    allow_order_discount = models.BooleanField(default=True)
    max_discount_percent = models.DecimalField(
        max_digits=5, decimal_places=2, null=True, blank=True,
        validators=[MinValueValidator(Decimal("0")), MaxValueValidator(Decimal("100"))],
    )
    discount_approval_threshold_percent = models.DecimalField(
        max_digits=5, decimal_places=2, null=True, blank=True,
        validators=[MinValueValidator(Decimal("0")), MaxValueValidator(Decimal("100"))],
    )

    class Meta(BusinessOwnedModel.Meta):
        constraints = [
            models.UniqueConstraint(fields=["business"], name="unique_sales_settings_per_business"),
        ]

    def __str__(self):
        return f"Sales settings for {self.business_id}"
