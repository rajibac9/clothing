"""
Warehouse-to-warehouse stock transfers (Phase 08 spec sections 17-19).
Stock only actually moves at `complete_transfer()` — never at
`approve_transfer()` — matching spec section 19's literal wording
("When a transfer is completed: Source -10, Destination +10").
"""

import logging

from django.db import transaction
from django.utils import timezone

from common.exceptions.exceptions import ApplicationError

from ..models import InventoryBalance, StockMovementType, StockTransfer, StockTransferLine, TransferStatus
from .stock import _post_movement, _validate_outgoing, get_or_create_balance

logger = logging.getLogger("erpfornepal.inventory")

# IN_TRANSIT is a real, valid status (kept for the spec's own
# recommended 4-state lifecycle and a future dedicated "ship" action)
# but nothing in Phase 08's own endpoint surface transitions a transfer
# into or out of it — see models/choices.py:TransferStatus's docstring.
VALID_TRANSFER_TRANSITIONS = {
    TransferStatus.DRAFT: {TransferStatus.APPROVED, TransferStatus.CANCELLED},
    TransferStatus.APPROVED: {TransferStatus.COMPLETED, TransferStatus.CANCELLED},
    TransferStatus.IN_TRANSIT: {TransferStatus.COMPLETED, TransferStatus.CANCELLED},
    TransferStatus.COMPLETED: set(),
    TransferStatus.CANCELLED: set(),
}


def _transition(transfer, new_status):
    allowed = VALID_TRANSFER_TRANSITIONS.get(transfer.status, set())
    if new_status not in allowed:
        raise ApplicationError(f"Cannot move a transfer from '{transfer.status}' to '{new_status}'.")
    transfer.status = new_status


def _validate_warehouses(tenant, source_warehouse, destination_warehouse):
    """Explicit pre-check, same pattern as WarehouseService._validate_branch
    (Development Rule 22's reasoning extends beyond just uniqueness
    constraints): a service-level ApplicationError here is what call
    sites — including direct, non-HTTP callers exercised by this app's
    own test suite — actually see. `full_clean()`'s own ValidationError
    still fires from `StockTransfer.clean()` as a defense-in-depth
    backstop if this is ever bypassed, but only the DRF/HTTP path
    translates that into a clean 400; a direct Python caller would
    otherwise see Django's own ValidationError instead of ApplicationError."""
    if source_warehouse.id == destination_warehouse.id:
        raise ApplicationError("Cannot transfer stock to the same warehouse.")
    if source_warehouse.business.tenant_id != tenant.id:
        raise ApplicationError("This warehouse does not belong to the current tenant.")
    if destination_warehouse.business.tenant_id != tenant.id:
        raise ApplicationError("This warehouse does not belong to the current tenant.")


def _save_lines(transfer, lines):
    seen_item_ids = set()
    for line in lines:
        item = line["item"]
        if item.pk in seen_item_ids:
            raise ApplicationError("Duplicate item in transfer lines.")
        seen_item_ids.add(item.pk)
        transfer_line = StockTransferLine(transfer=transfer, item=item, quantity=line["quantity"])
        transfer_line.full_clean()
        transfer_line.save()


@transaction.atomic
def create_transfer(*, tenant, source_warehouse, destination_warehouse, lines, requested_by=None, reference="", notes=""):
    """`lines`: [{"item": InventoryItem, "quantity": Decimal}, ...] —
    already resolved by the view (product/variant -> InventoryItem)."""
    if not lines:
        raise ApplicationError("A transfer must have at least one line.")
    _validate_warehouses(tenant, source_warehouse, destination_warehouse)

    transfer = StockTransfer(
        tenant=tenant,
        source_warehouse=source_warehouse,
        destination_warehouse=destination_warehouse,
        requested_by=requested_by,
        reference=reference,
        notes=notes,
    )
    transfer.full_clean(exclude=["tenant"])
    transfer.save()
    _save_lines(transfer, lines)

    logger.info("inventory.transfer_created", extra={"transfer_id": transfer.pk})
    return transfer


@transaction.atomic
def update_transfer(*, transfer, lines=None, **fields):
    """Only a DRAFT transfer's lines/fields may change — everything past
    that point is either an approve/complete/cancel action or immutable
    history."""
    transfer = StockTransfer.objects.select_for_update().get(pk=transfer.pk)
    if transfer.status != TransferStatus.DRAFT:
        raise ApplicationError("Only a DRAFT transfer can be edited.")

    for field, value in fields.items():
        setattr(transfer, field, value)
    transfer.full_clean(exclude=["tenant"])
    transfer.save()

    if lines is not None:
        transfer.lines.all().delete()
        _save_lines(transfer, lines)

    return transfer


@transaction.atomic
def approve_transfer(*, transfer, approved_by=None):
    transfer = StockTransfer.objects.select_for_update().get(pk=transfer.pk)
    _transition(transfer, TransferStatus.APPROVED)
    transfer.approved_by = approved_by
    transfer.approved_at = timezone.now()
    transfer.save(update_fields=["status", "approved_by", "approved_at", "updated_at"])
    logger.info("inventory.transfer_approved", extra={"transfer_id": transfer.pk})
    return transfer


@transaction.atomic
def complete_transfer(*, transfer, completed_by=None):
    """Atomic dual movement (spec section 19): TRANSFER_OUT from source
    and TRANSFER_IN to destination happen together, or neither happens.
    Every balance touched is locked up front, in a fixed order, so two
    concurrent transfers between the same two warehouses can never
    deadlock against each other."""
    transfer = StockTransfer.objects.select_for_update().get(pk=transfer.pk)
    _transition(transfer, TransferStatus.COMPLETED)

    lines = list(transfer.lines.select_related("item__product", "item__variant").all())
    if not lines:
        raise ApplicationError("Cannot complete a transfer with no lines.")

    lock_keys = sorted(
        {(transfer.source_warehouse_id, line.item_id) for line in lines}
        | {(transfer.destination_warehouse_id, line.item_id) for line in lines}
    )
    for warehouse_id, item_id in lock_keys:
        list(InventoryBalance.objects.select_for_update().filter(warehouse_id=warehouse_id, item_id=item_id))

    for line in lines:
        source_balance = get_or_create_balance(warehouse=transfer.source_warehouse, item=line.item, for_update=True)
        _validate_outgoing(source_balance, line.quantity)
        _post_movement(
            tenant=transfer.tenant,
            warehouse=transfer.source_warehouse,
            item=line.item,
            balance=source_balance,
            movement_type=StockMovementType.TRANSFER_OUT,
            quantity=-line.quantity,
            reference_type="stock_transfer",
            reference_id=str(transfer.public_id),
            reason=f"Transfer to {transfer.destination_warehouse.name}",
        )
        destination_balance = get_or_create_balance(warehouse=transfer.destination_warehouse, item=line.item, for_update=True)
        _post_movement(
            tenant=transfer.tenant,
            warehouse=transfer.destination_warehouse,
            item=line.item,
            balance=destination_balance,
            movement_type=StockMovementType.TRANSFER_IN,
            quantity=line.quantity,
            reference_type="stock_transfer",
            reference_id=str(transfer.public_id),
            reason=f"Transfer from {transfer.source_warehouse.name}",
        )

    transfer.completed_by = completed_by
    transfer.completed_at = timezone.now()
    transfer.save(update_fields=["status", "completed_by", "completed_at", "updated_at"])
    logger.info("inventory.transfer_completed", extra={"transfer_id": transfer.pk})
    return transfer


@transaction.atomic
def cancel_transfer(*, transfer, cancelled_by=None):
    transfer = StockTransfer.objects.select_for_update().get(pk=transfer.pk)
    _transition(transfer, TransferStatus.CANCELLED)
    transfer.cancelled_by = cancelled_by
    transfer.cancelled_at = timezone.now()
    transfer.save(update_fields=["status", "cancelled_by", "cancelled_at", "updated_at"])
    logger.info("inventory.transfer_cancelled", extra={"transfer_id": transfer.pk})
    return transfer
