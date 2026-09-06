"""
StockTransfer / StockTransferLine — warehouse-to-warehouse movement
(Phase 08 spec sections 17-19). Reuses Phase 05's Warehouse directly;
no new warehouse concept is introduced here.

Inherits TenantOwnedModel directly (not through either warehouse) for
the same reason StockMovement does: a transfer genuinely spans two
independent Warehouse rows, and `tenant` here is the transfer's OWN
tenant, validated against both warehouses in `clean()`/the service layer
rather than derived from either one specifically.
"""

import uuid

from django.core.exceptions import ValidationError
from django.core.validators import MinValueValidator
from django.db import models
from decimal import Decimal

from apps.tenants.models import TenantOwnedModel

from .choices import TransferStatus


class StockTransfer(TenantOwnedModel):
    public_id = models.UUIDField(default=uuid.uuid4, editable=False, unique=True)
    source_warehouse = models.ForeignKey(
        "warehouses.Warehouse", on_delete=models.PROTECT, related_name="outgoing_transfers"
    )
    destination_warehouse = models.ForeignKey(
        "warehouses.Warehouse", on_delete=models.PROTECT, related_name="incoming_transfers"
    )
    status = models.CharField(max_length=20, choices=TransferStatus.choices, default=TransferStatus.DRAFT, db_index=True)
    reference = models.CharField(max_length=64, blank=True, help_text="Optional external/human reference label.")
    notes = models.TextField(blank=True)

    requested_by = models.ForeignKey(
        "accounts.User", null=True, blank=True, on_delete=models.SET_NULL, related_name="+"
    )
    approved_by = models.ForeignKey(
        "accounts.User", null=True, blank=True, on_delete=models.SET_NULL, related_name="+"
    )
    completed_by = models.ForeignKey(
        "accounts.User", null=True, blank=True, on_delete=models.SET_NULL, related_name="+"
    )
    cancelled_by = models.ForeignKey(
        "accounts.User", null=True, blank=True, on_delete=models.SET_NULL, related_name="+"
    )

    approved_at = models.DateTimeField(null=True, blank=True)
    completed_at = models.DateTimeField(null=True, blank=True)
    cancelled_at = models.DateTimeField(null=True, blank=True)

    class Meta:
        ordering = ["-created_at"]
        constraints = [
            models.CheckConstraint(
                condition=~models.Q(source_warehouse=models.F("destination_warehouse")),
                name="transfer_source_ne_destination",
            ),
        ]
        indexes = [
            models.Index(fields=["tenant", "status"]),
            models.Index(fields=["source_warehouse"]),
            models.Index(fields=["destination_warehouse"]),
        ]

    def clean(self):
        super().clean()
        if self.source_warehouse_id and self.destination_warehouse_id:
            if self.source_warehouse_id == self.destination_warehouse_id:
                raise ValidationError({"destination_warehouse": "Cannot transfer stock to the same warehouse."})
            if self.source_warehouse.business.tenant_id != self.tenant_id:
                raise ValidationError({"source_warehouse": "This warehouse does not belong to the current tenant."})
            if self.destination_warehouse.business.tenant_id != self.tenant_id:
                raise ValidationError({"destination_warehouse": "This warehouse does not belong to the current tenant."})

    def __str__(self):
        return f"Transfer {self.public_id} ({self.source_warehouse} -> {self.destination_warehouse})"


class StockTransferLine(models.Model):
    transfer = models.ForeignKey(StockTransfer, on_delete=models.CASCADE, related_name="lines")
    item = models.ForeignKey("inventory.InventoryItem", on_delete=models.PROTECT, related_name="transfer_lines")
    quantity = models.DecimalField(max_digits=16, decimal_places=4, validators=[MinValueValidator(Decimal("0.0001"))])

    class Meta:
        constraints = [
            models.UniqueConstraint(fields=["transfer", "item"], name="unique_transfer_line_per_item"),
            models.CheckConstraint(condition=models.Q(quantity__gt=0), name="transfer_line_quantity_positive"),
        ]
        indexes = [models.Index(fields=["item"])]

    def __str__(self):
        return f"{self.item} x{self.quantity} ({self.transfer_id})"
