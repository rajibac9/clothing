"""
LoyaltyProgram (Phase 20 spec sections 6-7, 20, 27-29). One business's
own configurable rewards program — never a hard-coded name, rate, or
conversion.

BASE MODEL (Development Rule 53's continuation — Expense/Account/
Employee/Promotion/CouponCode all made the same choice): inherits
`BusinessOwnedModel` directly rather than `TenantOwnedModel`, per the
spec's own explicit field list (section 6 names `business`), for the
same reason as always — a business-scoped resource whose siblings
(`LoyaltyAccount`, `LoyaltyPointTransaction`) also need `business` for
their own reasons, and `BusinessProfile` being 1:1 with `Tenant` in this
system means there is never a real tenant/business distinction to lose.

EARNING/REDEMPTION CONFIG LIVES DIRECTLY ON THIS MODEL, NOT A SEPARATE
`LoyaltyEarningRule` (spec section 20: "do not create a massive generic
rule engine" — a single points-per-currency-unit rate and a single
redemption conversion rate are exactly the "simple configurable model"
section 13/20 ask for, not a one-to-many relationship needing its own
table). `points_per_currency_unit` governs EARNING (spec section 20);
`redemption_value_per_point` governs REDEMPTION (spec section 27) — two
independent Decimal rates, deliberately not derived from each other,
since a program may reasonably earn more generously than it redeems.
"""

import uuid
from decimal import Decimal

from django.core.validators import MaxValueValidator, MinValueValidator
from django.db import models
from django.db.models.functions import Lower

from common.validators import CURRENCY_CODE_VALIDATOR

from apps.businesses.models import BusinessOwnedModel


class LoyaltyProgram(BusinessOwnedModel):
    public_id = models.UUIDField(default=uuid.uuid4, editable=False, unique=True)
    name = models.CharField(max_length=200)
    code = models.CharField(max_length=50, help_text="Short reference code, unique within the business (case-insensitively).")
    description = models.TextField(blank=True)

    is_active = models.BooleanField(default=True, help_text="A 2-state on/off switch — see module docstring on why no richer status is needed here.")

    points_name = models.CharField(
        max_length=50, default="Points", help_text="Customer-facing label for this program's points, e.g. 'Points', 'Stars', 'Miles'.",
    )

    currency = models.CharField(max_length=3, validators=[CURRENCY_CODE_VALIDATOR], help_text="Currency this program's rates are denominated in.")

    # --- Earning (spec sections 20-23) ---
    points_per_currency_unit = models.DecimalField(
        max_digits=10, decimal_places=4, default=Decimal("1"), validators=[MinValueValidator(Decimal("0.0001"))],
        help_text="Points earned per 1 unit of qualifying spend (see services/earning.py for the exact qualifying-spend policy).",
    )

    # --- Redemption (spec sections 27-29) ---
    redemption_value_per_point = models.DecimalField(
        max_digits=10, decimal_places=6, default=Decimal("0.01"), validators=[MinValueValidator(Decimal("0.000001"))],
        help_text="Currency value of 1 point when redeemed, e.g. 0.01 means 100 points = 1 unit of currency.",
    )
    minimum_points_to_redeem = models.PositiveIntegerField(default=0, help_text="0 = no minimum.")
    maximum_redemption_percent = models.DecimalField(
        max_digits=5, decimal_places=2, null=True, blank=True, validators=[MinValueValidator(Decimal("0.01")), MaxValueValidator(Decimal("100"))],
        help_text="Maximum share of an order's qualifying spend that may be paid with points. Null = no cap.",
    )

    # --- Expiration foundation (spec sections 43-46) ---
    points_expiry_enabled = models.BooleanField(default=False)
    points_expiry_days = models.PositiveIntegerField(
        null=True, blank=True, help_text="Days after earning that points expire. Required when points_expiry_enabled is True.",
    )

    created_by = models.ForeignKey("accounts.User", null=True, blank=True, on_delete=models.SET_NULL, related_name="+")
    updated_by = models.ForeignKey("accounts.User", null=True, blank=True, on_delete=models.SET_NULL, related_name="+")

    class Meta:
        ordering = ["business_id", "name"]
        constraints = [
            models.UniqueConstraint(Lower("code"), "business", name="unique_loyalty_program_code_per_business_ci"),
        ]
        indexes = [models.Index(fields=["business", "is_active"])]

    def __str__(self):
        return f"{self.name} ({self.code})"

    def save(self, *args, **kwargs):
        if self.code:
            self.code = self.code.strip().upper()
        super().save(*args, **kwargs)
