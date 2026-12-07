"""
TaxSettings (spec sections 19-21). ONE row per business.

NO TAX RATE / "Default Tax" FIELD HERE — inspection before writing this
model (spec section 5) confirmed this project has NO tax-rate/tax-engine
model anywhere: `SalesOrderLine.tax_amount`/`PurchaseOrderLine.tax_amount`
are plain, manually-set Decimal fields (Phase 12/10's own design), and
Phase 21's own tax report already found and documented this exact gap
("no tax-rate engine exists" -> reported unavailable rather than
approximated). Spec section 19's "Default Tax"/section 21's "connection
to existing tax records" both assume a tax-rate engine that doesn't
exist — inventing one here, inside Settings, would violate spec section
19's OWN "do not duplicate the actual tax calculation logic" (there
would be nothing real for a rate to plug into) and section 98's "do not
turn Settings into where business logic lives". This model therefore
holds only the DISPLAY/behavioral flags that need no rate engine at
all — see docs/settings/TAX_SETTINGS.md for the full reasoning.
"""

from django.db import models

from apps.businesses.models import BusinessOwnedModel

from ..choices import TaxDisplayMode


class TaxSettings(BusinessOwnedModel):
    tax_enabled = models.BooleanField(default=False)
    prices_include_tax = models.BooleanField(
        default=False,
        help_text="Display convention only (spec section 20) — never recalculates any stored subtotal/tax/total.",
    )
    tax_display_mode = models.CharField(max_length=20, choices=TaxDisplayMode.choices, default=TaxDisplayMode.SEPARATE_ON_INVOICE)

    class Meta(BusinessOwnedModel.Meta):
        constraints = [
            models.UniqueConstraint(fields=["business"], name="unique_tax_settings_per_business"),
        ]

    def __str__(self):
        return f"Tax settings for {self.business_id}"
