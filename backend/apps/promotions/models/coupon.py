"""
CouponCode (Phase 19 spec section 27) — the customer-facing redeemable
code, deliberately a SEPARATE model from `Promotion.code` (see that
model's own docstring). One promotion may have zero coupons (auto-applies
with no code), one coupon (the common case), or several (e.g. distinct
codes for distinct distribution channels of the SAME underlying
promotion) — never the reverse; a coupon always belongs to exactly one
promotion.

Extends `BusinessOwnedModel` (not a plain model) specifically so
`code` can be enforced unique PER BUSINESS across every promotion in one
DB constraint (spec section 27: "unique within tenant") — a plain model
reaching business only through `promotion.business` couldn't express that
constraint directly. `clean()` cross-validates that this coupon's own
`business` always agrees with `promotion.business`, so the denormalized
column can never drift.
"""

import uuid

from django.core.exceptions import ValidationError
from django.db import models
from django.db.models.functions import Lower

from apps.businesses.models import BusinessOwnedModel


class CouponCode(BusinessOwnedModel):
    public_id = models.UUIDField(default=uuid.uuid4, editable=False, unique=True)
    promotion = models.ForeignKey("promotions.Promotion", on_delete=models.CASCADE, related_name="coupons")
    code = models.CharField(max_length=50, help_text="Normalized to uppercase, trimmed.")

    usage_limit = models.PositiveIntegerField(null=True, blank=True, help_text="Null = unlimited.")
    usage_limit_per_customer = models.PositiveIntegerField(null=True, blank=True, help_text="Null = unlimited.")
    usage_count = models.PositiveIntegerField(default=0, editable=False)

    starts_at = models.DateTimeField(null=True, blank=True, help_text="Null = usable as soon as active.")
    expires_at = models.DateTimeField(null=True, blank=True, help_text="Null = no separate expiry from the promotion's own.")
    # A coupon is a simple two-state config row — mirrors CustomerGroup/
    # Brand/Category's own single `is_active` boolean exactly (never a
    # richer lifecycle; only Promotion itself needs one of those).
    is_active = models.BooleanField(default=True)

    created_by = models.ForeignKey("accounts.User", null=True, blank=True, on_delete=models.SET_NULL, related_name="+")

    class Meta:
        ordering = ["business_id", "code"]
        constraints = [
            models.UniqueConstraint(Lower("code"), "business", name="unique_coupon_code_per_business_ci"),
        ]
        indexes = [
            models.Index(fields=["business", "is_active"]),
            models.Index(fields=["promotion"]),
        ]

    def __str__(self):
        return self.code

    def clean(self):
        super().clean()
        if self.promotion_id and self.business_id and self.promotion.business_id != self.business_id:
            raise ValidationError({"promotion": "This promotion does not belong to the same business as this coupon."})
        if self.starts_at and self.expires_at and self.expires_at <= self.starts_at:
            raise ValidationError({"expires_at": "Must be after starts_at."})

    def save(self, *args, **kwargs):
        if self.code:
            self.code = self.code.strip().upper()
        super().save(*args, **kwargs)
