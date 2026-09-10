"""
Promotion — the one, centralized, server-authoritative discount rule
(Phase 19 spec sections 1-2, 6). Every discount POS/Sales/a future
e-commerce channel ever applies traces back to a row here; nothing
downstream invents its own discount number.

BASE MODEL (Development Rule 53's continuation — Expense/Account/
Employee/Department/JobPosition all made the same choice): inherits
`apps.businesses.models.BusinessOwnedModel` directly rather than
`apps.tenants.models.TenantOwnedModel`, even though Product/Category/
Brand/Customer (everything this model targets) are all `TenantOwnedModel`
themselves. Branch-scope validation (spec section 35: "validate branch
belongs to the same tenant/business") needs a real `business` column to
compare against, the same reasoning Rule 53 already established — and
since `BusinessProfile` is 1:1 with `Tenant` in this system, `business`
and `tenant` are never actually in tension; `.for_tenant(tenant)` still
resolves correctly one join deeper, exactly as it does for every other
Rule-53 model.

WHY NO SEPARATE `is_active` FIELD (spec section 6 suggests one; this
model deliberately omits it): the spec's own suggested field list
includes both `status` (a real lifecycle) and `is_active` (a boolean) on
the same model. This project already has precedent for exactly this
choice going BOTH ways — Employee keeps both because employment_status
has 6+ values and "is this person currently employed" is a genuinely
separate question 5 different services keep in sync; Product/Customer/
ProductVariant/Category/Brand instead each keep ONLY ONE of the two
(never both) specifically to avoid "one more thing that could disagree."
Promotion's `status` here only ever stores 4 values (DRAFT/ACTIVE/PAUSED/
ARCHIVED — see `choices.py`), and "is this promotion currently giving a
discount" is fully and exactly answered by `status == ACTIVE` plus the
time window — a second boolean would be perfectly redundant with
`status`, not a genuinely separate axis the way Employee's was. So this
model follows the Product/Customer precedent instead: ONE lifecycle
field, no parallel boolean. See `computed_status`/`is_currently_available`
below for how spec section 8's full 6-state list ("DRAFT/SCHEDULED/
ACTIVE/PAUSED/EXPIRED/ARCHIVED") is still fully honored — SCHEDULED and
EXPIRED are computed, read-only, time-derived values, never stored.

NO SEPARATE `PromotionAction`/`PromotionRule` MODEL (spec sections 39-40,
60 explicitly leave this open — "do not create unnecessary models if a
cleaner existing pattern already exists" / "do not build arbitrary
executable expressions"): one Promotion has exactly one discount action
and a small, fixed set of typed conditions, so `promotion_type`/
`percentage`/`fixed_amount`/`maximum_discount_amount` (the action) and
`minimum_order_amount`/`minimum_quantity`/`*_scope` (the conditions) live
as plain columns directly on this model instead of a polymorphic child
table that would only ever hold one row per promotion. Multi-value
conditions (which products/categories/brands/customers/branches) DO get
their own tables — see `targets.py` — because those are genuinely
one-to-many.
"""

import uuid
from decimal import Decimal

from django.core.exceptions import ValidationError
from django.core.validators import MaxValueValidator, MinValueValidator
from django.db import models
from django.db.models.functions import Lower
from django.utils import timezone

from common.validators import CURRENCY_CODE_VALIDATOR

from apps.businesses.models import BusinessOwnedModel

from .choices import ApplicationLevel, BranchScope, ChannelScope, CustomerScope, PromotionStatus, PromotionType, StackingPolicy, TargetScope


class Promotion(BusinessOwnedModel):
    public_id = models.UUIDField(
        default=uuid.uuid4,
        editable=False,
        unique=True,
        help_text="Stable external identifier. Used in URLs instead of the internal primary key.",
    )
    name = models.CharField(max_length=200)
    code = models.CharField(
        max_length=50,
        blank=True,
        help_text="Optional internal reference code (spec section 9) — NOT the customer-facing coupon "
        "code (see CouponCode). A promotion with no code and no coupons auto-applies with no code entry.",
    )
    description = models.TextField(blank=True)

    promotion_type = models.CharField(max_length=25, choices=PromotionType.choices)
    status = models.CharField(max_length=10, choices=PromotionStatus.choices, default=PromotionStatus.DRAFT, db_index=True)

    priority = models.PositiveIntegerField(default=0, help_text="Higher priority is evaluated first (spec section 24).")
    stacking_policy = models.CharField(max_length=10, choices=StackingPolicy.choices, default=StackingPolicy.STACKABLE)
    application_level = models.CharField(max_length=12, choices=ApplicationLevel.choices, default=ApplicationLevel.LINE_LEVEL)

    target_scope = models.CharField(max_length=20, choices=TargetScope.choices, default=TargetScope.ALL_PRODUCTS)
    customer_scope = models.CharField(max_length=20, choices=CustomerScope.choices, default=CustomerScope.ALL_CUSTOMERS)
    branch_scope = models.CharField(max_length=20, choices=BranchScope.choices, default=BranchScope.ALL_BRANCHES)
    channel_scope = models.CharField(max_length=10, choices=ChannelScope.choices, default=ChannelScope.ALL)

    percentage = models.DecimalField(
        max_digits=5, decimal_places=2, null=True, blank=True,
        validators=[MinValueValidator(Decimal("0.01")), MaxValueValidator(Decimal("100"))],
        help_text="Required for PERCENTAGE_DISCOUNT. 0 < percentage <= 100.",
    )
    fixed_amount = models.DecimalField(
        max_digits=14, decimal_places=4, null=True, blank=True, validators=[MinValueValidator(Decimal("0.01"))],
        help_text="Required for FIXED_AMOUNT_DISCOUNT.",
    )
    maximum_discount_amount = models.DecimalField(
        max_digits=14, decimal_places=4, null=True, blank=True, validators=[MinValueValidator(0)],
        help_text="Only meaningful for PERCENTAGE_DISCOUNT (spec section 23).",
    )

    minimum_order_amount = models.DecimalField(max_digits=14, decimal_places=4, default=Decimal("0"), validators=[MinValueValidator(0)])
    minimum_quantity = models.DecimalField(max_digits=14, decimal_places=4, default=Decimal("0"), validators=[MinValueValidator(0)])

    currency = models.CharField(max_length=3, validators=[CURRENCY_CODE_VALIDATOR])

    usage_limit = models.PositiveIntegerField(null=True, blank=True, help_text="Null = unlimited.")
    usage_limit_per_customer = models.PositiveIntegerField(null=True, blank=True, help_text="Null = unlimited.")
    usage_count = models.PositiveIntegerField(
        default=0, editable=False, help_text="Denormalized, incremented only under a row lock — see services/usage.py."
    )

    start_at = models.DateTimeField()
    end_at = models.DateTimeField(null=True, blank=True, help_text="Null = no end date (open-ended).")

    created_by = models.ForeignKey("accounts.User", null=True, blank=True, on_delete=models.SET_NULL, related_name="+")
    updated_by = models.ForeignKey("accounts.User", null=True, blank=True, on_delete=models.SET_NULL, related_name="+")

    class Meta:
        ordering = ["-priority", "-created_at"]
        constraints = [
            models.UniqueConstraint(Lower("code"), "business", condition=models.Q(code__gt=""), name="unique_promotion_code_per_business_ci"),
            models.CheckConstraint(condition=models.Q(minimum_order_amount__gte=0), name="promotion_minimum_order_amount_non_negative"),
            models.CheckConstraint(condition=models.Q(minimum_quantity__gte=0), name="promotion_minimum_quantity_non_negative"),
        ]
        indexes = [
            models.Index(fields=["business", "status"]),
            models.Index(fields=["business", "start_at", "end_at"]),
            models.Index(fields=["code"]),
        ]

    def __str__(self):
        return f"{self.name} ({self.promotion_type})"

    def clean(self):
        super().clean()
        if self.promotion_type not in PromotionType.implemented_types():
            raise ValidationError({"promotion_type": f"'{self.promotion_type}' is not supported yet in this phase."})
        if self.promotion_type == PromotionType.PERCENTAGE_DISCOUNT:
            if self.percentage is None:
                raise ValidationError({"percentage": "Required for a percentage discount."})
            if self.fixed_amount is not None:
                raise ValidationError({"fixed_amount": "Must be blank for a percentage discount."})
        if self.promotion_type == PromotionType.FIXED_AMOUNT_DISCOUNT:
            if self.fixed_amount is None:
                raise ValidationError({"fixed_amount": "Required for a fixed amount discount."})
            if self.percentage is not None:
                raise ValidationError({"percentage": "Must be blank for a fixed amount discount."})
            if self.maximum_discount_amount is not None:
                raise ValidationError({"maximum_discount_amount": "Only applies to a percentage discount."})
        if self.end_at is not None and self.start_at is not None and self.end_at <= self.start_at:
            raise ValidationError({"end_at": "Must be after start_at."})

    @property
    def computed_status(self):
        """The read-only, time-derived status spec section 8 asks for —
        see module docstring for why SCHEDULED/EXPIRED are never stored."""
        if self.status in (PromotionStatus.ARCHIVED, PromotionStatus.PAUSED, PromotionStatus.DRAFT):
            return self.status
        now = timezone.now()
        if now < self.start_at:
            return PromotionStatus.SCHEDULED
        if self.end_at is not None and now > self.end_at:
            return PromotionStatus.EXPIRED
        return PromotionStatus.ACTIVE

    @property
    def is_currently_available(self):
        return self.computed_status == PromotionStatus.ACTIVE

    @property
    def requires_coupon(self):
        return bool(self.coupons.all())
