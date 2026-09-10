"""
PromotionUsage (Phase 19 spec section 29) — the one, authoritative record
of an actual, finalized promotion application. NEVER written at
preview/validate time (spec section 32) — only by `services/usage.py`'s
`apply_and_record_promotions_on_confirm()`, itself only ever invoked by
`signals.py` reacting to a SalesOrder reaching CONFIRMED.

HISTORICAL SNAPSHOTS (spec section 70): `promotion_name_snapshot`/
`promotion_code_snapshot`/`coupon_code_snapshot`/`promotion_type_snapshot`
are captured ONCE, at usage-recording time — a `Promotion` can be edited
or archived later without this row's own record of what actually
happened ever changing, the same snapshot discipline `SalesOrder`'s own
`customer_name_snapshot` already established (Phase 12).

REVERSAL, NOT DELETION (spec sections 54, 69, Development Rule 57): when
a CONFIRMED sales order carrying promotion usage is later CANCELLED,
`is_reversed`/`reversed_at` are set — the row itself is never deleted,
and every usage-limit count query explicitly filters `is_reversed=False`
rather than counting rows.

`UniqueConstraint(promotion, sales_order)` is the actual concurrency-
safety mechanism (not just an app-level check-then-act) — see
`services/usage.py`'s own docstring for why this, together with a
`select_for_update()` on the `Promotion`/`CouponCode` row, is what makes
a usage-limit race safe.
"""

import uuid

from django.core.validators import MinValueValidator
from django.db import models

from apps.businesses.models import BusinessOwnedModel

from .choices import ApplicationLevel, PromotionType


class PromotionUsage(BusinessOwnedModel):
    public_id = models.UUIDField(default=uuid.uuid4, editable=False, unique=True)
    promotion = models.ForeignKey("promotions.Promotion", on_delete=models.PROTECT, related_name="usages")
    coupon = models.ForeignKey("promotions.CouponCode", null=True, blank=True, on_delete=models.PROTECT, related_name="usages")
    customer = models.ForeignKey(
        "customers.Customer", null=True, blank=True, on_delete=models.PROTECT, related_name="promotion_usages",
        help_text="Null for an anonymous/walk-in sale.",
    )
    sales_order = models.ForeignKey("sales.SalesOrder", on_delete=models.PROTECT, related_name="promotion_usages")

    discount_amount = models.DecimalField(max_digits=14, decimal_places=4, validators=[MinValueValidator(0)])
    application_level = models.CharField(max_length=12, choices=ApplicationLevel.choices)

    promotion_name_snapshot = models.CharField(max_length=200, blank=True)
    promotion_code_snapshot = models.CharField(max_length=50, blank=True)
    coupon_code_snapshot = models.CharField(max_length=50, blank=True)
    promotion_type_snapshot = models.CharField(max_length=25, choices=PromotionType.choices)

    is_override = models.BooleanField(default=False, help_text="True if an authorized `promotions.promotion.override` bypassed a soft eligibility condition.")
    override_by = models.ForeignKey("accounts.User", null=True, blank=True, on_delete=models.SET_NULL, related_name="+")

    is_reversed = models.BooleanField(default=False)
    reversed_at = models.DateTimeField(null=True, blank=True)

    idempotency_key = models.CharField(max_length=150, blank=True, default="")
    used_at = models.DateTimeField(auto_now_add=True)

    class Meta:
        ordering = ["-used_at"]
        constraints = [
            models.UniqueConstraint(fields=["promotion", "sales_order"], name="unique_promotion_usage_per_order"),
            models.UniqueConstraint(
                fields=["idempotency_key"], condition=models.Q(idempotency_key__gt=""), name="unique_promotion_usage_idempotency_key"
            ),
        ]
        indexes = [
            models.Index(fields=["business", "promotion"]),
            models.Index(fields=["customer"]),
            models.Index(fields=["sales_order"]),
            models.Index(fields=["coupon"]),
        ]

    def __str__(self):
        return f"{self.promotion_name_snapshot} on {self.sales_order_id} (-{self.discount_amount})"
