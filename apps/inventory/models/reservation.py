"""
StockReservation — a foundation for future Sales/POS/E-commerce (Phase
08 spec section 20): stock that's physically on-hand but temporarily
committed to some future order/process. Reserving never touches
`on_hand_quantity` — only `InventoryBalance.reserved_quantity` — so
`available_quantity = on_hand - reserved` reflects the commitment
without pretending the goods have physically left the warehouse.
"""

import uuid
from decimal import Decimal

from django.core.validators import MinValueValidator
from django.db import models

from apps.tenants.models import TenantOwnedModel

from .choices import ReservationStatus


class StockReservation(TenantOwnedModel):
    public_id = models.UUIDField(default=uuid.uuid4, editable=False, unique=True)
    warehouse = models.ForeignKey("warehouses.Warehouse", on_delete=models.PROTECT, related_name="reservations")
    item = models.ForeignKey("inventory.InventoryItem", on_delete=models.PROTECT, related_name="reservations")
    # The ORIGINAL, fixed reservation amount — never mutated after
    # creation (that's what "quantity > 0, always" below means).
    quantity = models.DecimalField(max_digits=16, decimal_places=4, validators=[MinValueValidator(Decimal("0.0001"))])
    # How much of `quantity` has been released so far (Phase 12 spec
    # sections 29, 32-33 — a single confirm-time reservation consumed
    # across several partial Sales fulfillments). 0 for the whole life
    # of a reservation that's only ever released in full (every Phase 08
    # caller); see services/reservations.py:release_reservation()'s own
    # docstring for the partial-release path this field enables.
    released_quantity = models.DecimalField(max_digits=16, decimal_places=4, default=Decimal("0"))
    status = models.CharField(max_length=20, choices=ReservationStatus.choices, default=ReservationStatus.ACTIVE, db_index=True)

    # Deliberately a plain string, not a FK — same reasoning as
    # StockMovement.reference_type/reference_id (spec section 36): a
    # future Sales/POS/E-commerce order is just a reference_type value,
    # never a schema change here.
    reference_type = models.CharField(max_length=50, blank=True)
    reference_id = models.CharField(max_length=64, blank=True)

    reserved_by = models.ForeignKey(
        "accounts.User", null=True, blank=True, on_delete=models.SET_NULL, related_name="+"
    )
    released_by = models.ForeignKey(
        "accounts.User", null=True, blank=True, on_delete=models.SET_NULL, related_name="+"
    )
    released_at = models.DateTimeField(null=True, blank=True)
    notes = models.TextField(blank=True)

    class Meta:
        ordering = ["-created_at"]
        constraints = [
            models.CheckConstraint(condition=models.Q(quantity__gt=0), name="reservation_quantity_positive"),
            models.CheckConstraint(condition=models.Q(released_quantity__gte=0), name="reservation_released_quantity_non_negative"),
            models.CheckConstraint(
                condition=models.Q(released_quantity__lte=models.F("quantity")), name="reservation_released_not_exceeding_quantity"
            ),
        ]
        indexes = [
            models.Index(fields=["tenant", "status"]),
            models.Index(fields=["warehouse", "item"]),
            models.Index(fields=["reference_type", "reference_id"]),
        ]

    def __str__(self):
        return f"Reservation {self.public_id} ({self.status}) — {self.item} x{self.quantity}"

    @property
    def remaining_quantity(self):
        return self.quantity - self.released_quantity
