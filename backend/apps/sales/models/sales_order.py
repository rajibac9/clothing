"""
SalesOrder (Phase 12 spec sections 3-9, 37, 44). "A customer has ordered
these products" — never inventory itself. See services/fulfillment.py
for the one place inventory actually changes.

TENANT OWNERSHIP: inherits `apps.tenants.models.TenantOwnedModel`
directly, with no `business` FK — the same rejection Product/Supplier/
PurchaseOrder/Customer already made. A SalesOrder also genuinely spans
THREE independent, already-tenant-scoped relations at once —
`customer` (tenant-owned directly, Phase 11, and OPTIONAL — spec
section 7's anonymous/walk-in support), `warehouse` (business-owned,
Phase 05), and `branch` (business-owned, Phase 05, also optional) —
the same "spans multiple chains, validate each explicitly" shape
`StockTransfer`/`SupplierProduct`/`PurchaseOrder` are already in
(Development Rule 31/35).

CUSTOMER/PRODUCT SNAPSHOTS (spec sections 8-9, 58): `customer_name_
snapshot`/`customer_email_snapshot`/`customer_phone_snapshot` and the
two address-snapshot JSON fields are captured ONCE, at order creation,
from whatever the customer's records say at that moment — never a live
reference. If the Customer's own email later changes, this order keeps
showing what it showed when placed. `billing_address_snapshot`/
`shipping_address_snapshot` deliberately hold only the same public
fields `CustomerAddressSerializer` would return (Phase 11) — never the
customer's internal notes, which have no place in a commercial
document's address block anyway.
"""

import uuid
from decimal import Decimal

from django.core.validators import MinValueValidator
from django.db import models

from common.validators import CURRENCY_CODE_VALIDATOR

from apps.tenants.models import TenantOwnedModel

from .choices import OrderSource, SalesOrderStatus


class SalesOrder(TenantOwnedModel):
    public_id = models.UUIDField(
        default=uuid.uuid4,
        editable=False,
        unique=True,
        help_text="Stable external identifier. Used in URLs instead of the internal primary key.",
    )
    customer = models.ForeignKey(
        "customers.Customer",
        null=True,
        blank=True,
        on_delete=models.PROTECT,
        related_name="sales_orders",
        help_text="Null for an anonymous/walk-in sale (spec section 7) — never forced.",
    )
    branch = models.ForeignKey(
        "branches.Branch", null=True, blank=True, on_delete=models.PROTECT, related_name="sales_orders"
    )
    warehouse = models.ForeignKey(
        "warehouses.Warehouse", on_delete=models.PROTECT, related_name="sales_orders", help_text="Fulfillment warehouse."
    )

    order_number = models.CharField(max_length=32, editable=False, help_text="Server-generated (see services/numbering.py).")
    status = models.CharField(max_length=20, choices=SalesOrderStatus.choices, default=SalesOrderStatus.DRAFT, db_index=True)

    source = models.CharField(
        max_length=12, choices=OrderSource.choices, blank=True, default="", db_index=True, help_text="Where the customer ordered; empty when nobody said."
    )
    request_key = models.UUIDField(null=True, blank=True, editable=False, help_text="Made by the form. Sending it twice gives one order.")

    order_date = models.DateField()
    currency = models.CharField(max_length=3, validators=[CURRENCY_CODE_VALIDATOR])

    # Header-level monetary fields — stored and recalculated, same
    # reasoning as PurchaseOrder's own totals (Phase 10 precedent): the
    # calculation order is documented once, in
    # services/calculations.py:calculate_sales_order_totals().
    subtotal = models.DecimalField(max_digits=14, decimal_places=4, default=Decimal("0"), validators=[MinValueValidator(0)])
    discount_amount = models.DecimalField(max_digits=14, decimal_places=4, default=Decimal("0"), validators=[MinValueValidator(0)])
    tax_amount = models.DecimalField(max_digits=14, decimal_places=4, default=Decimal("0"), validators=[MinValueValidator(0)])
    shipping_amount = models.DecimalField(max_digits=14, decimal_places=4, default=Decimal("0"), validators=[MinValueValidator(0)])
    other_charges = models.DecimalField(max_digits=14, decimal_places=4, default=Decimal("0"), validators=[MinValueValidator(0)])
    total_amount = models.DecimalField(max_digits=14, decimal_places=4, default=Decimal("0"), validators=[MinValueValidator(0)])

    # Snapshots — see module docstring.
    customer_name_snapshot = models.CharField(max_length=255, blank=True)
    customer_email_snapshot = models.EmailField(blank=True)
    customer_phone_snapshot = models.CharField(max_length=30, blank=True)
    billing_address_snapshot = models.JSONField(default=dict, blank=True)
    shipping_address_snapshot = models.JSONField(default=dict, blank=True)

    customer_reference = models.CharField(max_length=100, blank=True, help_text="The customer's own PO/reference number, if given.")

    # Phase 19 (Development Rule 44's continuation — a backward-compatible
    # extension of an earlier phase's model, mirroring Phase 15's own
    # `SalesOrderLine.returned_quantity` addition exactly): the coupon
    # code a customer wants applied, set while the order is still DRAFT
    # (it is just an ordinary field on `SalesOrderUpdateSerializer`/
    # `create_sales_order()` — no new apps.sales service needed for it).
    # It is NOT authoritative by itself — apps.promotions re-validates and
    # applies it for real the moment this order is CONFIRMED (see
    # apps.promotions.signals), never trusting that a coupon merely
    # having been typed in means it's valid. Every existing Phase 12/13/14
    # caller that never sets this is completely unaffected — default "".
    applied_coupon_code = models.CharField(max_length=50, blank=True, default="")

    notes = models.TextField(blank=True, help_text="Customer-facing notes.")
    internal_notes = models.TextField(blank=True, help_text="Never shown to the customer.")

    created_by = models.ForeignKey("accounts.User", null=True, blank=True, on_delete=models.SET_NULL, related_name="+")
    confirmed_by = models.ForeignKey("accounts.User", null=True, blank=True, on_delete=models.SET_NULL, related_name="+")
    cancelled_by = models.ForeignKey("accounts.User", null=True, blank=True, on_delete=models.SET_NULL, related_name="+")
    closed_by = models.ForeignKey("accounts.User", null=True, blank=True, on_delete=models.SET_NULL, related_name="+")

    confirmed_at = models.DateTimeField(null=True, blank=True)
    cancelled_at = models.DateTimeField(null=True, blank=True)
    fulfilled_at = models.DateTimeField(null=True, blank=True)
    closed_at = models.DateTimeField(null=True, blank=True)

    class Meta:
        ordering = ["-created_at"]
        constraints = [
            models.UniqueConstraint(fields=["tenant", "order_number"], name="unique_so_number_per_tenant"),
            models.UniqueConstraint(fields=["tenant", "request_key"], name="unique_so_request_key_per_tenant"),
        ]
        indexes = [
            models.Index(fields=["tenant", "status"]),
            models.Index(fields=["order_number"]),
            models.Index(fields=["customer"]),
            models.Index(fields=["warehouse"]),
            models.Index(fields=["branch"]),
            models.Index(fields=["order_date"]),
        ]

    def __str__(self):
        return f"{self.order_number} ({self.customer_name_snapshot or 'walk-in'})"

    @property
    def is_editable(self):
        return self.status == SalesOrderStatus.DRAFT
