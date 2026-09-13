"""PurchaseSettings (spec sections 30-31). ONE row per business.
`approval_threshold_amount` is stored/validated only, not enforced —
same reasoning as `SalesSettings`'s own discount threshold; see
docs/settings/PURCHASE_SETTINGS.md."""

from decimal import Decimal

from django.core.validators import MinValueValidator
from django.db import models

from apps.businesses.models import BusinessOwnedModel


class PurchaseSettings(BusinessOwnedModel):
    default_supplier = models.ForeignKey("suppliers.Supplier", null=True, blank=True, on_delete=models.SET_NULL, related_name="+")
    default_warehouse = models.ForeignKey("warehouses.Warehouse", null=True, blank=True, on_delete=models.SET_NULL, related_name="+")
    require_purchase_approval = models.BooleanField(default=False)
    approval_threshold_amount = models.DecimalField(max_digits=14, decimal_places=4, null=True, blank=True, validators=[MinValueValidator(Decimal("0"))])
    allow_purchase_without_supplier = models.BooleanField(default=False)

    class Meta(BusinessOwnedModel.Meta):
        constraints = [
            models.UniqueConstraint(fields=["business"], name="unique_purchase_settings_per_business"),
        ]

    def __str__(self):
        return f"Purchase settings for {self.business_id}"
