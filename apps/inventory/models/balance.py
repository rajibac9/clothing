"""
InventoryBalance — the current stock position of one InventoryItem at
one Warehouse (Phase 08 spec section 6): "WAREHOUSE + SELLABLE ITEM +
QUANTITY".

Neither `Warehouse` (a Business-owned model, tenant via
`business.tenant`) nor `InventoryItem` (a Product-owned model, tenant
via `product.tenant`) is individually "the" tenant owner of a balance
row — a balance genuinely joins two independent ownership chains, which
is exactly the cross-tenant-combination risk Phase 08 spec section 4
calls out explicitly ("Tenant A Product + Tenant B Warehouse... must be
rejected"). So this is NOT a *OwnedModel subclass; `clean()` below
verifies both sides agree, and `InventoryBalanceQuerySet.for_tenant()`
re-implements the same method name/signature the other *OwnedModel
bases use (resolving through `warehouse__business__tenant`) purely so
`apps.tenants.mixins.TenantScopedQuerySetMixin` keeps working unchanged
in the ViewSet.

`available_quantity` is a computed property, never a stored column
(spec section 7: "Do not store available_quantity as an independently
editable value") — it can never silently drift from
on_hand - reserved because there is nothing to drift; recomputed on
every access.
"""

import uuid

from django.core.exceptions import ValidationError
from django.db import models


class InventoryBalanceQuerySet(models.QuerySet):
    def for_tenant(self, tenant):
        return self.filter(warehouse__business__tenant=tenant)


class InventoryBalanceManager(models.Manager):
    def get_queryset(self):
        return InventoryBalanceQuerySet(self.model, using=self._db)

    def for_tenant(self, tenant):
        return self.get_queryset().for_tenant(tenant)


class InventoryBalance(models.Model):
    public_id = models.UUIDField(
        default=uuid.uuid4,
        editable=False,
        unique=True,
        help_text="Stable external identifier. Used in URLs instead of the internal primary key.",
    )
    warehouse = models.ForeignKey("warehouses.Warehouse", on_delete=models.PROTECT, related_name="inventory_balances")
    item = models.ForeignKey("inventory.InventoryItem", on_delete=models.PROTECT, related_name="balances")

    # No MinValueValidator(0) here — a negative on_hand_quantity is a
    # deliberately supported, explicit policy state (allow_negative_stock),
    # not a data-integrity violation (Phase 08 spec section 13).
    on_hand_quantity = models.DecimalField(max_digits=16, decimal_places=4, default=0)
    reserved_quantity = models.DecimalField(max_digits=16, decimal_places=4, default=0)
    reorder_level = models.DecimalField(max_digits=16, decimal_places=4, default=0)
    reorder_quantity = models.DecimalField(max_digits=16, decimal_places=4, default=0)

    allow_negative_stock = models.BooleanField(
        default=False, help_text="Per warehouse+item override. Seeded from InventorySettings at creation time."
    )
    is_active = models.BooleanField(default=True)

    created_at = models.DateTimeField(auto_now_add=True)
    updated_at = models.DateTimeField(auto_now=True)

    objects = InventoryBalanceManager()

    class Meta:
        constraints = [
            models.UniqueConstraint(fields=["warehouse", "item"], name="unique_balance_per_warehouse_item"),
            models.CheckConstraint(condition=models.Q(reserved_quantity__gte=0), name="balance_reserved_quantity_non_negative"),
            models.CheckConstraint(condition=models.Q(reorder_level__gte=0), name="balance_reorder_level_non_negative"),
            models.CheckConstraint(condition=models.Q(reorder_quantity__gte=0), name="balance_reorder_quantity_non_negative"),
        ]
        indexes = [
            models.Index(fields=["warehouse", "is_active"]),
            models.Index(fields=["item"]),
        ]

    def clean(self):
        super().clean()
        if self.warehouse_id and self.item_id and self.warehouse.business.tenant_id != self.item.product.tenant_id:
            raise ValidationError("This warehouse and inventory item belong to different tenants.")

    def __str__(self):
        return f"{self.item} @ {self.warehouse} = {self.on_hand_quantity}"

    # -- Computed stock figures (Phase 08 spec sections 7, 25-26) -----------

    @property
    def available_quantity(self):
        return self.on_hand_quantity - self.reserved_quantity

    @property
    def is_low_stock(self):
        """
        Chosen consistently against AVAILABLE quantity, not on-hand (spec
        section 25 explicitly asks this be a documented choice): stock
        that's on-hand but already reserved for something else isn't
        really available to reorder against, so available_quantity is
        the more honest "do we need to reorder?" signal.
        """
        return self.available_quantity <= self.reorder_level
