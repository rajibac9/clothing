"""
Stock reservations (Phase 08 spec sections 20-22) — a foundation for
future Sales/POS/E-commerce, not itself an order. Reserving never
touches on_hand_quantity, only reserved_quantity.
"""

import logging

from django.db import transaction
from django.utils import timezone

from common.exceptions.exceptions import ApplicationError

from ..models import ReservationStatus, StockMovementType, StockReservation
from .stock import _post_movement, get_or_create_balance, get_or_create_item

logger = logging.getLogger("erpfornepal.inventory")


@transaction.atomic
def reserve_stock(
    *, tenant, warehouse, quantity, product=None, variant=None, reserved_by=None, reference_type="", reference_id="", notes=""
):
    if quantity <= 0:
        raise ApplicationError("Reservation quantity must be greater than zero.")

    item = get_or_create_item(product=product or (variant.product if variant else None), variant=variant)
    balance = get_or_create_balance(warehouse=warehouse, item=item, for_update=True)

    if balance.available_quantity < quantity:
        raise ApplicationError(
            f"Insufficient available stock to reserve: {balance.available_quantity} available, {quantity} requested."
        )

    reservation = StockReservation(
        tenant=tenant,
        warehouse=warehouse,
        item=item,
        quantity=quantity,
        reserved_by=reserved_by,
        reference_type=reference_type,
        reference_id=reference_id,
        notes=notes,
    )
    reservation.full_clean(exclude=["tenant"])
    reservation.save()

    _post_movement(
        tenant=tenant,
        warehouse=warehouse,
        item=item,
        balance=balance,
        movement_type=StockMovementType.RESERVATION,
        quantity=quantity,
        reference_type="reservation",
        reference_id=str(reservation.public_id),
        reason="Stock reserved",
    )
    logger.info("inventory.stock_reserved", extra={"reservation_id": reservation.pk})
    return reservation


@transaction.atomic
def release_reservation(*, reservation, quantity=None, released_by=None):
    """`quantity=None` (the original, Phase 08 behavior) releases
    whatever remains of the reservation in full. A future consumer that
    only wants to release PART of a reservation (Phase 12's Sales
    fulfillment — a single order-line reservation consumed across
    several partial fulfillments) may pass an explicit `quantity`
    instead; `reservation.released_quantity` accumulates by that amount
    — the original `quantity` field is NEVER mutated (it stays the
    fixed, original reservation amount) — and the reservation only
    flips to RELEASED once nothing remains
    (`remaining_quantity` reaches zero). Backward compatible: every
    existing caller that never passes `quantity` behaves exactly as
    before."""
    reservation = StockReservation.objects.select_for_update().get(pk=reservation.pk)
    if reservation.status == ReservationStatus.RELEASED:
        raise ApplicationError("This reservation has already been released.")

    release_quantity = reservation.remaining_quantity if quantity is None else quantity
    if release_quantity <= 0:
        raise ApplicationError("Release quantity must be greater than zero.")
    if release_quantity > reservation.remaining_quantity:
        raise ApplicationError(
            f"Cannot release {release_quantity}; only {reservation.remaining_quantity} remains reserved on this reservation."
        )

    balance = get_or_create_balance(warehouse=reservation.warehouse, item=reservation.item, for_update=True)
    if balance.reserved_quantity - release_quantity < 0:
        # Defense in depth (spec section 22: "Never allow reserved_quantity
        # < 0") — should be unreachable given reserve_stock's own
        # invariant, but this is the last line of defense if it ever is.
        raise ApplicationError("Releasing this reservation would make reserved quantity negative.")

    _post_movement(
        tenant=reservation.tenant,
        warehouse=reservation.warehouse,
        item=reservation.item,
        balance=balance,
        movement_type=StockMovementType.RELEASE,
        quantity=-release_quantity,
        reference_type="reservation",
        reference_id=str(reservation.public_id),
        reason="Reservation released",
    )
    reservation.released_quantity = reservation.released_quantity + release_quantity
    if reservation.released_quantity >= reservation.quantity:
        reservation.status = ReservationStatus.RELEASED
        reservation.released_by = released_by
        reservation.released_at = timezone.now()
        reservation.save(update_fields=["released_quantity", "status", "released_by", "released_at", "updated_at"])
    else:
        reservation.save(update_fields=["released_quantity", "updated_at"])
    logger.info(
        "inventory.stock_reservation_released",
        extra={"reservation_id": reservation.pk, "quantity": str(release_quantity), "remaining": str(reservation.remaining_quantity)},
    )
    return reservation
