"""
SalesFulfillment service layer — the ONLY place, in the entire Sales
app, that inventory actually changes (Phase 12 spec sections 3, 30-33,
36). `post_sales_fulfillment()` calls `apps.inventory.services.
sell_stock()` (a Phase 12 addition to the Phase 08 inventory app —
never a duplicated implementation), and partially/fully releases the
order line's own confirm-time `StockReservation` by the SAME quantity
in the same transaction (spec section 29's "Release consumed
reservation -> Inventory decreases", as one atomic pair of movements
per line: RELEASE + SALE).

FULFILLMENT CANCELLATION (spec sections 37-38): a POSTED fulfillment is
NOT cancellable in this phase — the identical, deliberate decision
Phase 10 made for `GoodsReceipt` (Phase 08's `StockMovement` rows are
immutable; a real reversal/return workflow is a later-phase decision,
not invented here under time pressure). Only a DRAFT fulfillment (no
inventory effect yet) may be cancelled.
"""

import logging
from decimal import Decimal

from django.db import transaction
from django.utils import timezone

from common.exceptions.exceptions import ApplicationError
from common.validators import validate_quantity_precision

from apps.inventory.models import ReservationStatus, StockReservation
from apps.inventory.services import release_reservation, sell_stock

from ..models import SalesFulfillment, SalesFulfillmentLine, SalesFulfillmentStatus, SalesOrder, SalesOrderLine, SalesOrderStatus
from .numbering import next_sales_fulfillment_number

logger = logging.getLogger("erpfornepal.sales")


def _refresh_fulfillment_status(sales_order):
    """Computed exclusively from line quantities (spec section 32) —
    never a user-facing action. Only ever called from within
    post_sales_fulfillment()'s own transaction, with the order row
    already locked by the caller."""
    so_lines = list(sales_order.lines.all())
    total_ordered = sum((line.quantity for line in so_lines), Decimal("0"))
    total_fulfilled = sum((line.fulfilled_quantity for line in so_lines), Decimal("0"))
    if total_fulfilled <= 0:
        return
    new_status = SalesOrderStatus.FULFILLED if total_fulfilled >= total_ordered else SalesOrderStatus.PARTIALLY_FULFILLED
    if sales_order.status != new_status:
        sales_order.status = new_status
        if new_status == SalesOrderStatus.FULFILLED:
            sales_order.fulfilled_at = timezone.now()
            sales_order.save(update_fields=["status", "fulfilled_at", "updated_at"])
        else:
            sales_order.save(update_fields=["status", "updated_at"])


@transaction.atomic
def create_sales_fulfillment(*, tenant, sales_order, warehouse=None, fulfilled_by=None, notes="", idempotency_key="", lines):
    if idempotency_key:
        existing = SalesFulfillment.objects.filter(tenant=tenant, idempotency_key=idempotency_key).first()
        if existing is not None:
            return existing

    if sales_order.tenant_id != tenant.id:
        raise ApplicationError("This sales order does not belong to the current tenant.")
    if sales_order.status not in SalesOrderStatus.fulfillable_statuses():
        raise ApplicationError(f"Cannot fulfill a sales order in status '{sales_order.status}'.")

    warehouse = warehouse or sales_order.warehouse
    if warehouse.business.tenant_id != tenant.id:
        raise ApplicationError("This warehouse does not belong to the current tenant.")

    if not lines:
        raise ApplicationError("A sales fulfillment must include at least one line.")

    fulfillment_number = next_sales_fulfillment_number(tenant=tenant)
    fulfillment = SalesFulfillment(
        tenant=tenant,
        sales_order=sales_order,
        warehouse=warehouse,
        fulfillment_number=fulfillment_number,
        notes=notes,
        idempotency_key=idempotency_key,
    )
    fulfillment.full_clean(exclude=["tenant", "fulfillment_number"])
    fulfillment.save()

    seen_so_line_ids = set()
    for line_data in lines:
        so_line = line_data["sales_order_line"]
        if so_line.sales_order_id != sales_order.id:
            raise ApplicationError("This sales order line does not belong to the given sales order.")
        if so_line.pk in seen_so_line_ids:
            raise ApplicationError("Duplicate sales order line in this fulfillment.")
        seen_so_line_ids.add(so_line.pk)

        quantity = line_data["quantity"]
        if quantity <= 0:
            raise ApplicationError("Fulfilled quantity must be greater than zero.")
        remaining = so_line.remaining_quantity
        if quantity > remaining:
            raise ApplicationError(
                f"Cannot fulfill {quantity} for {so_line.product}; only {remaining} remains on this line "
                "(over-fulfillment is not allowed)."
            )
        validate_quantity_precision(quantity, so_line.product.unit)

        line = SalesFulfillmentLine(
            fulfillment=fulfillment,
            sales_order_line=so_line,
            product=so_line.product,
            variant=so_line.variant,
            unit=so_line.product.unit,
            quantity=quantity,
            notes=line_data.get("notes", ""),
        )
        line.full_clean(exclude=["fulfillment"])
        line.save()

    logger.info("sales.fulfillment_created", extra={"fulfillment_id": fulfillment.pk, "sales_order_id": sales_order.pk})
    return fulfillment


@transaction.atomic
def update_sales_fulfillment(*, fulfillment, **fields):
    if fulfillment.status != SalesFulfillmentStatus.DRAFT:
        raise ApplicationError(f"Cannot modify a fulfillment in status '{fulfillment.status}'.")
    for field, value in fields.items():
        setattr(fulfillment, field, value)
    fulfillment.full_clean(exclude=["tenant", "fulfillment_number"])
    fulfillment.save()
    logger.info("sales.fulfillment_updated", extra={"fulfillment_id": fulfillment.pk})
    return fulfillment


@transaction.atomic
def post_sales_fulfillment(*, fulfillment, posted_by=None):
    """Locks the fulfillment, its order, and every order line it
    touches — in a fixed (sorted-by-pk) order, the same deadlock-
    avoidance discipline Phase 10's post_goods_receipt() uses — before
    calling sell_stock() + release_reservation() once per line."""
    fulfillment = SalesFulfillment.objects.select_for_update().get(pk=fulfillment.pk)
    if fulfillment.status != SalesFulfillmentStatus.DRAFT:
        raise ApplicationError(f"This fulfillment has already been {fulfillment.status} — it cannot be posted again.")

    sales_order = SalesOrder.objects.select_for_update().get(pk=fulfillment.sales_order_id)
    if sales_order.status not in SalesOrderStatus.fulfillable_statuses():
        raise ApplicationError(f"Cannot post a fulfillment against a sales order in status '{sales_order.status}'.")

    lines = list(fulfillment.lines.select_related("sales_order_line", "product", "variant").all())
    if not lines:
        raise ApplicationError("Cannot post a fulfillment with no lines.")

    so_line_ids = sorted({line.sales_order_line_id for line in lines})
    locked_so_lines = {sol.pk: sol for sol in SalesOrderLine.objects.select_for_update().filter(pk__in=so_line_ids)}

    for line in lines:
        so_line = locked_so_lines[line.sales_order_line_id]
        remaining = so_line.remaining_quantity
        if line.quantity > remaining:
            raise ApplicationError(
                f"Cannot fulfill {line.quantity} for {so_line.product}; only {remaining} remains "
                "(over-fulfillment is not allowed)."
            )

        reservation = StockReservation.objects.select_for_update().filter(
            reference_type="sales_order_line", reference_id=str(so_line.pk), status=ReservationStatus.ACTIVE
        ).first()
        if reservation is None:
            raise ApplicationError(f"No active stock reservation found for {so_line.product} on this order.")

        sell_stock(
            warehouse=fulfillment.warehouse,
            product=so_line.product,
            variant=so_line.variant,
            quantity=line.quantity,
            performed_by=posted_by,
            reference_type="sales_fulfillment",
            reference_id=str(fulfillment.public_id),
            reason=f"Sales fulfillment {fulfillment.fulfillment_number} against {sales_order.order_number}",
            idempotency_key=f"sales_fulfillment:{fulfillment.public_id}:{so_line.pk}",
        )
        release_reservation(reservation=reservation, quantity=line.quantity, released_by=posted_by)

        so_line.fulfilled_quantity = so_line.fulfilled_quantity + line.quantity
        so_line.save(update_fields=["fulfilled_quantity", "updated_at"])

    fulfillment.status = SalesFulfillmentStatus.POSTED
    fulfillment.fulfilled_by = posted_by
    fulfillment.fulfilled_at = timezone.now()
    fulfillment.save(update_fields=["status", "fulfilled_by", "fulfilled_at", "updated_at"])

    _refresh_fulfillment_status(sales_order)

    logger.info("sales.fulfillment_posted", extra={"fulfillment_id": fulfillment.pk, "sales_order_id": sales_order.pk})
    return fulfillment


@transaction.atomic
def cancel_sales_fulfillment(*, fulfillment):
    fulfillment = SalesFulfillment.objects.select_for_update().get(pk=fulfillment.pk)
    if fulfillment.status == SalesFulfillmentStatus.POSTED:
        raise ApplicationError(
            "A posted sales fulfillment cannot be cancelled — inventory movements are immutable. "
            "Use a stock adjustment instead if a correction is needed."
        )
    if fulfillment.status == SalesFulfillmentStatus.CANCELLED:
        raise ApplicationError("This fulfillment has already been cancelled.")
    fulfillment.status = SalesFulfillmentStatus.CANCELLED
    fulfillment.save(update_fields=["status", "updated_at"])
    logger.info("sales.fulfillment_cancelled", extra={"fulfillment_id": fulfillment.pk})
    return fulfillment
