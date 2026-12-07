"""
LoyaltyTier (Phase 20 spec sections 12-14, 40-41). A plain `models.Model`
(not `TenantOwnedModel`/`BusinessOwnedModel`) — tenant/business ownership
is reached through `program.business`/`program.business.tenant`, the
same "no redundant, independently-settable ownership column" discipline
`PromotionProductTarget`/`SalesOrderLine`/`EmployeeAddress` already
established. The spec's own section 12 field list names `tenant`
directly, but giving `LoyaltyTier` its OWN `tenant` FK alongside
`program` (itself business-owned) would risk the two disagreeing
(`tier.tenant != tier.program.business.tenant`) for zero benefit — the
same reasoning that keeps `ProductVariant`/`SalesOrderLine` from
carrying a redundant tenant column of their own.

QUALIFICATION METRIC — LIFETIME POINTS ONLY (spec sections 13, 41's own
explicit steer): `minimum_spend`-based qualification is deliberately
NOT implemented. Section 41 recommends lifetime qualification
specifically so redeeming points never causes an accidental downgrade,
and section 13 only requires picking ONE clearly documented metric —
building both would mean two parallel, occasionally-conflicting
qualification systems for a "keep it simple" phase. `LoyaltyAccount.
lifetime_points_earned` (never decremented by redemption, only by an
explicit reversal) is the sole input to tier calculation.
"""

import uuid
from decimal import Decimal

from django.core.exceptions import ValidationError
from django.core.validators import MinValueValidator
from django.db import models
from django.db.models.functions import Lower


class LoyaltyTier(models.Model):
    program = models.ForeignKey("loyalty.LoyaltyProgram", on_delete=models.CASCADE, related_name="tiers")
    public_id = models.UUIDField(default=uuid.uuid4, editable=False, unique=True)

    name = models.CharField(max_length=100)
    code = models.CharField(max_length=32, help_text="Short reference code, unique within the program (case-insensitively).")
    description = models.TextField(blank=True)

    minimum_lifetime_points = models.PositiveIntegerField(
        default=0, help_text="A customer qualifies for this tier once LoyaltyAccount.lifetime_points_earned reaches this value.",
    )
    points_multiplier = models.DecimalField(
        max_digits=5, decimal_places=2, default=Decimal("1.00"), validators=[MinValueValidator(Decimal("0.01"))],
        help_text="Multiplies POINTS EARNED at this tier — never applied to product prices (spec section 14).",
    )
    sort_order = models.PositiveIntegerField(default=0)
    is_active = models.BooleanField(default=True)

    created_at = models.DateTimeField(auto_now_add=True)
    updated_at = models.DateTimeField(auto_now=True)

    class Meta:
        ordering = ["program_id", "minimum_lifetime_points"]
        constraints = [
            models.UniqueConstraint(Lower("code"), "program", name="unique_loyalty_tier_code_per_program_ci"),
        ]
        indexes = [models.Index(fields=["program", "is_active"]), models.Index(fields=["program", "minimum_lifetime_points"])]

    def __str__(self):
        return f"{self.name} ({self.program.name})"

    def clean(self):
        super().clean()
        if self.points_multiplier is not None and self.points_multiplier <= 0:
            raise ValidationError({"points_multiplier": "Must be greater than zero."})

    def save(self, *args, **kwargs):
        if self.code:
            self.code = self.code.strip().upper()
        super().save(*args, **kwargs)
