"""
POSSettings (spec sections 32-35) — the ONE settings scope this phase
implements branch overrides for (spec section 62's own explicit
example: "Branch B -> different receipt configuration"), alongside
`DocumentSettings`.

`branch IS NULL` = the business-wide default row (exactly one per
business); `branch` set = that ONE branch's override (exactly one per
branch) — the same NULL-means-default, two-partial-unique-constraints
shape `Role.code`/`PaymentMethod.code` already established for
system-vs-tenant-scoped rows, applied here to business-vs-branch scope
instead. `services.resolve_pos_settings(branch)` is the ONE place the
hierarchy (spec section 63: business default, then branch override) is
actually resolved — never re-implemented at a call site.
"""

from django.db import models

from apps.businesses.models import BusinessOwnedModel


class POSSettings(BusinessOwnedModel):
    branch = models.ForeignKey(
        "branches.Branch", null=True, blank=True, on_delete=models.CASCADE, related_name="pos_settings_overrides",
        help_text="Null = this business's own default row. Set = this ONE branch's override.",
    )
    default_warehouse = models.ForeignKey("warehouses.Warehouse", null=True, blank=True, on_delete=models.SET_NULL, related_name="+")
    default_payment_method = models.ForeignKey("payments.PaymentMethod", null=True, blank=True, on_delete=models.SET_NULL, related_name="+")
    auto_print_receipt = models.BooleanField(default=True)
    ask_customer = models.BooleanField(default=False)
    allow_hold_sale = models.BooleanField(default=True)
    allow_discount = models.BooleanField(default=True)
    allow_return = models.BooleanField(default=True)

    class Meta(BusinessOwnedModel.Meta):
        constraints = [
            models.UniqueConstraint(fields=["business"], condition=models.Q(branch__isnull=True), name="unique_pos_settings_default_per_business"),
            models.UniqueConstraint(fields=["business", "branch"], condition=models.Q(branch__isnull=False), name="unique_pos_settings_per_branch"),
        ]

    def __str__(self):
        return f"POS settings for {self.business_id} ({self.branch_id or 'default'})"
