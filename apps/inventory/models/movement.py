"""
StockMovement — the immutable ledger (Phase 08 spec sections 8-10).
Every physical (or reserved-quantity) stock change is one row here;
"current on-hand = sum of all applicable stock movements" is the
invariant this table exists to make provably true (spec section 10).

Inherits apps.tenants.models.TenantOwnedModel directly — a deliberate,
explicit exception to the usual "derive tenant through relations"
pattern this project otherwise follows everywhere (Development Rule 11).
The spec's own suggested field list (section 8) explicitly names
`tenant` as a movement field, and there's a real, non-cosmetic reason to
honor that here specifically: this table is a high-volume, append-only
audit ledger meant to be queried directly and often ("show me every
movement for this tenant in a date range" — spec section 34), so paying
for a `warehouse__business__tenant` join on every such query — the cost
every other inventory model in this app happily pays because it's
low-volume administrative data — is exactly the kind of unnecessary
overhead Development Rule 44 (indexes on tenant/warehouse/item/...)
warns against. A direct, indexed `tenant` column is the right call for
a ledger table specifically.

IMMUTABILITY (spec section 9): `save()` refuses any update to an
existing row — the only way to correct a posted movement is a new,
compensating movement, never an edit. `delete()` is refused
unconditionally. This is enforced here, in the model, as defense in
depth beyond "the service layer simply never calls update on one" —
Django Admin or a future careless script can't bypass it either.
"""

import uuid

from django.db import models

from apps.tenants.models import TenantOwnedModel

from common.exceptions.exceptions import ApplicationError

from .choices import StockMovementType


class StockMovement(TenantOwnedModel):
    public_id = models.UUIDField(
        default=uuid.uuid4,
        editable=False,
        unique=True,
        help_text="Stable external identifier. Used in URLs instead of the internal primary key.",
    )
    warehouse = models.ForeignKey("warehouses.Warehouse", on_delete=models.PROTECT, related_name="stock_movements")
    item = models.ForeignKey("inventory.InventoryItem", on_delete=models.PROTECT, related_name="movements")
    unit = models.ForeignKey(
        "products.Unit",
        null=True,
        blank=True,
        on_delete=models.PROTECT,
        related_name="+",
        help_text="Snapshot of the item's unit at the time of this movement — preserves historical "
        "meaning even if the product's own unit is changed later.",
    )

    movement_type = models.CharField(max_length=20, choices=StockMovementType.choices, db_index=True)
    # Signed delta. For an ON_HAND_TYPES movement, applied directly to
    # InventoryBalance.on_hand_quantity; for a RESERVED_TYPES movement
    # (RESERVATION/RELEASE), applied to reserved_quantity instead — see
    # StockMovementType's own docstring. Never re-derived from
    # movement_type + an unsigned magnitude: keeping the sign IN the
    # stored value is what makes "on-hand = sum of movements" a literal
    # SQL SUM(), not a CASE-WHEN reconstruction.
    quantity = models.DecimalField(max_digits=16, decimal_places=4)

    reference_type = models.CharField(
        max_length=50, blank=True, help_text="e.g. 'stock_transfer', 'stock_count', 'reservation', 'manual'."
    )
    # A plain string, deliberately not a FK (spec section 36: "Avoid
    # fragile foreign keys to modules that do not exist yet") — Purchase/
    # Sale/Return references a future phase adds are just another
    # reference_type value, never a schema change here.
    reference_id = models.CharField(max_length=64, blank=True)

    reason = models.CharField(max_length=255, blank=True)
    notes = models.TextField(blank=True)

    performed_by = models.ForeignKey(
        "accounts.User", null=True, blank=True, on_delete=models.SET_NULL, related_name="+"
    )
    occurred_at = models.DateTimeField(help_text="When this movement is effective (usually now; backdatable for opening stock).")

    # Idempotency (spec section 43): a client-supplied key, unique per
    # tenant when given. A retried request with the same key is detected
    # by the service layer BEFORE any balance mutation and returns the
    # original movement rather than posting a second one.
    idempotency_key = models.CharField(max_length=100, blank=True)

    class Meta:
        ordering = ["-occurred_at", "-id"]
        constraints = [
            models.UniqueConstraint(
                fields=["tenant", "idempotency_key"],
                condition=models.Q(idempotency_key__gt=""),
                name="unique_stock_movement_idempotency_key_per_tenant",
            ),
        ]
        indexes = [
            models.Index(fields=["tenant", "warehouse", "item"]),
            models.Index(fields=["item", "occurred_at"]),
            models.Index(fields=["movement_type"]),
            models.Index(fields=["reference_type", "reference_id"]),
        ]

    def __str__(self):
        return f"{self.movement_type} {self.quantity} — {self.item} @ {self.warehouse}"

    def save(self, *args, **kwargs):
        if self.pk is not None:
            raise ApplicationError("Stock movements are immutable once posted; create a compensating movement instead.")
        super().save(*args, **kwargs)

    def delete(self, *args, **kwargs):
        raise ApplicationError("Stock movements can never be deleted — history is permanent.")

    @property
    def affects_on_hand(self):
        return self.movement_type in StockMovementType.on_hand_types()

    @property
    def affects_reserved(self):
        return self.movement_type in StockMovementType.reserved_types()
