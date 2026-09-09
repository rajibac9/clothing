"""
PurchaseOrder (Phase 10 spec sections 4-7, 32-35). "We have ordered
these products from this supplier" — never inventory itself (see
services/goods_receipts.py for the one place inventory actually
changes).

TENANT OWNERSHIP: inherits apps.tenants.models.TenantOwnedModel
directly, with NO `business` FK — the spec's own suggested field list
(section 4) includes one, but this project rejects it for the exact
reason Phase 06 rejected it on Product and Phase 09 rejected it on
Supplier (see apps/suppliers/models/supplier.py's module docstring): a
BusinessProfile is optional, deferred registration paperwork, never a
prerequisite for placing an order. A PurchaseOrder also genuinely spans
TWO independent, already-tenant-scoped relations — `supplier` (tenant-
owned directly, Phase 09) and `warehouse` (business-owned, Phase 05,
tenant via `warehouse.business.tenant`) — neither of which individually
"owns" it, the same shape Phase 08's StockTransfer/StockReservation and
Phase 09's SupplierProduct are already in (Development Rule 31/35).
`tenant` is validated against both explicitly in the service layer
(services/purchase_orders.py) rather than assumed from either FK alone.

MONEY FIELDS ARE STORED, NOT COMPUTED PROPERTIES: unlike
InventoryBalance.available_quantity (a trivial on_hand - reserved that
can never drift), a PO's totals depend on summing every line plus
header-level charges — expensive to recompute on every read, and
genuinely useful as indexed, queryable columns for future reporting
(spec section 61: "reporting-ready architecture"). They are ALWAYS kept
in sync by services/calculations.py:calculate_purchase_order_totals(),
called after every line/header-charge change — never independently
settable by a client (see serializers — no serializer field for these
after creation).
"""

import uuid
from decimal import Decimal

from django.core.validators import MinValueValidator
from django.db import models

from common.validators import CURRENCY_CODE_VALIDATOR

from apps.tenants.models import TenantOwnedModel

from .choices import PurchaseOrderStatus


class PurchaseOrder(TenantOwnedModel):
    public_id = models.UUIDField(
        default=uuid.uuid4,
        editable=False,
        unique=True,
        help_text="Stable external identifier. Used in URLs instead of the internal primary key.",
    )
    supplier = models.ForeignKey("suppliers.Supplier", on_delete=models.PROTECT, related_name="purchase_orders")
    warehouse = models.ForeignKey(
        "warehouses.Warehouse", on_delete=models.PROTECT, related_name="purchase_orders", help_text="Destination warehouse."
    )

    po_number = models.CharField(max_length=32, editable=False, help_text="Server-generated (see services/numbering.py).")
    status = models.CharField(max_length=20, choices=PurchaseOrderStatus.choices, default=PurchaseOrderStatus.DRAFT, db_index=True)

    order_date = models.DateField()
    expected_delivery_date = models.DateField(null=True, blank=True)

    supplier_reference = models.CharField(max_length=100, blank=True, help_text="The supplier's own quote/reference number.")
    currency = models.CharField(max_length=3, validators=[CURRENCY_CODE_VALIDATOR])

    # Header-level monetary fields — see module docstring for the
    # calculation order (documented in full in
    # services/calculations.py:calculate_purchase_order_totals()).
    subtotal = models.DecimalField(max_digits=14, decimal_places=4, default=Decimal("0"), validators=[MinValueValidator(0)])
    discount_amount = models.DecimalField(max_digits=14, decimal_places=4, default=Decimal("0"), validators=[MinValueValidator(0)])
    tax_amount = models.DecimalField(max_digits=14, decimal_places=4, default=Decimal("0"), validators=[MinValueValidator(0)])
    shipping_amount = models.DecimalField(max_digits=14, decimal_places=4, default=Decimal("0"), validators=[MinValueValidator(0)])
    other_charges = models.DecimalField(max_digits=14, decimal_places=4, default=Decimal("0"), validators=[MinValueValidator(0)])
    total_amount = models.DecimalField(max_digits=14, decimal_places=4, default=Decimal("0"), validators=[MinValueValidator(0)])

    notes = models.TextField(blank=True, help_text="Supplier-facing notes.")
    internal_notes = models.TextField(blank=True, help_text="Never shown to the supplier.")

    created_by = models.ForeignKey("accounts.User", null=True, blank=True, on_delete=models.SET_NULL, related_name="+")
    submitted_by = models.ForeignKey("accounts.User", null=True, blank=True, on_delete=models.SET_NULL, related_name="+")
    approved_by = models.ForeignKey("accounts.User", null=True, blank=True, on_delete=models.SET_NULL, related_name="+")
    sent_by = models.ForeignKey("accounts.User", null=True, blank=True, on_delete=models.SET_NULL, related_name="+")
    cancelled_by = models.ForeignKey("accounts.User", null=True, blank=True, on_delete=models.SET_NULL, related_name="+")
    closed_by = models.ForeignKey("accounts.User", null=True, blank=True, on_delete=models.SET_NULL, related_name="+")

    submitted_at = models.DateTimeField(null=True, blank=True)
    approved_at = models.DateTimeField(null=True, blank=True)
    sent_at = models.DateTimeField(null=True, blank=True)
    cancelled_at = models.DateTimeField(null=True, blank=True)
    closed_at = models.DateTimeField(null=True, blank=True)

    class Meta:
        ordering = ["-created_at"]
        constraints = [
            models.UniqueConstraint(fields=["tenant", "po_number"], name="unique_po_number_per_tenant"),
        ]
        indexes = [
            models.Index(fields=["tenant", "status"]),
            models.Index(fields=["po_number"]),
            models.Index(fields=["supplier"]),
            models.Index(fields=["warehouse"]),
            models.Index(fields=["order_date"]),
            models.Index(fields=["expected_delivery_date"]),
        ]

    def __str__(self):
        return f"{self.po_number} ({self.supplier})"

    @property
    def is_editable(self):
        return self.status in PurchaseOrderStatus.editable_statuses()
