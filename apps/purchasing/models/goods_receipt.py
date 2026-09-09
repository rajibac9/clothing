"""
GoodsReceipt (Phase 10 spec sections 20-22, 28, 31). "These quantities
have physically arrived" — the only place, in the entire Purchasing
app, where inventory actually changes, and only once (see
services/goods_receipts.py:post_goods_receipt()).

Inherits apps.tenants.models.TenantOwnedModel directly rather than
deriving tenant through `purchase_order` — the same reasoning as every
other model in this app that spans independent relations (`warehouse`
here defaults to the PO's own, but may be deliberately overridden to a
different tenant-owned warehouse for a split/redirected delivery, so it
is genuinely a second relation, not a strict subset of `purchase_order`).
"""

import uuid

from django.db import models

from apps.tenants.models import TenantOwnedModel

from .choices import GoodsReceiptStatus


class GoodsReceipt(TenantOwnedModel):
    public_id = models.UUIDField(default=uuid.uuid4, editable=False, unique=True)

    purchase_order = models.ForeignKey("purchasing.PurchaseOrder", on_delete=models.PROTECT, related_name="goods_receipts")
    warehouse = models.ForeignKey("warehouses.Warehouse", on_delete=models.PROTECT, related_name="goods_receipts")

    receipt_number = models.CharField(max_length=32, editable=False)
    status = models.CharField(max_length=20, choices=GoodsReceiptStatus.choices, default=GoodsReceiptStatus.DRAFT, db_index=True)

    receipt_date = models.DateField()
    supplier_delivery_note = models.CharField(max_length=100, blank=True)

    received_by = models.ForeignKey("accounts.User", null=True, blank=True, on_delete=models.SET_NULL, related_name="+")
    posted_by = models.ForeignKey("accounts.User", null=True, blank=True, on_delete=models.SET_NULL, related_name="+")
    cancelled_by = models.ForeignKey("accounts.User", null=True, blank=True, on_delete=models.SET_NULL, related_name="+")

    posted_at = models.DateTimeField(null=True, blank=True)
    cancelled_at = models.DateTimeField(null=True, blank=True)

    notes = models.TextField(blank=True)

    # Idempotency (spec section 28): a client-supplied key, unique per
    # tenant when given — a retried "create this receipt" request
    # returns the original receipt instead of creating a duplicate.
    # Double-POSTING an already-created receipt is separately guarded by
    # its own one-way DRAFT -> POSTED status check (see
    # post_goods_receipt() — a retried .../post/ call 400s immediately
    # rather than re-applying the same receiving).
    idempotency_key = models.CharField(max_length=100, blank=True)

    class Meta:
        ordering = ["-created_at"]
        constraints = [
            models.UniqueConstraint(fields=["tenant", "receipt_number"], name="unique_receipt_number_per_tenant"),
            models.UniqueConstraint(
                fields=["tenant", "idempotency_key"],
                condition=models.Q(idempotency_key__gt=""),
                name="unique_goods_receipt_idempotency_key_per_tenant",
            ),
        ]
        indexes = [
            models.Index(fields=["tenant", "status"]),
            models.Index(fields=["receipt_number"]),
            models.Index(fields=["purchase_order"]),
            models.Index(fields=["warehouse"]),
            models.Index(fields=["receipt_date"]),
        ]

    def __str__(self):
        return f"{self.receipt_number} ({self.purchase_order_id})"
