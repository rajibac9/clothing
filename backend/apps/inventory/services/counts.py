"""
Stock counts (Phase 08 spec sections 23-24). `expected_quantity` for
each line is computed fresh from the CURRENT balance at finalization
time, never from whatever it was when the count was drafted — see
models/count.py's module docstring.
"""

import logging

from django.db import transaction
from django.utils import timezone

from common.exceptions.exceptions import ApplicationError

from ..models import StockCount, StockCountLine, StockCountStatus, StockMovementType
from .stock import _post_movement, get_or_create_balance

logger = logging.getLogger("erpfornepal.inventory")


@transaction.atomic
def create_count(*, tenant, warehouse, items, created_by=None, notes=""):
    """`items`: [InventoryItem, ...] to be counted. `counted_quantity`
    starts blank on every line — filled in via `set_counted_quantities`."""
    if not items:
        raise ApplicationError("A stock count must include at least one item.")

    count = StockCount(tenant=tenant, warehouse=warehouse, created_by=created_by, notes=notes)
    count.full_clean(exclude=["tenant"])
    count.save()

    seen_item_ids = set()
    for item in items:
        if item.pk in seen_item_ids:
            raise ApplicationError("Duplicate item in stock count.")
        seen_item_ids.add(item.pk)
        StockCountLine.objects.create(count=count, item=item)

    logger.info("inventory.stock_count_created", extra={"count_id": count.pk})
    return count


@transaction.atomic
def set_counted_quantities(*, count, quantities):
    """`quantities`: {item_pk: Decimal, ...}. DRAFT moves to IN_PROGRESS
    the first time any line is counted."""
    count = StockCount.objects.select_for_update().get(pk=count.pk)
    if count.status == StockCountStatus.COMPLETED:
        raise ApplicationError("This stock count has already been finalized.")
    if count.status == StockCountStatus.CANCELLED:
        raise ApplicationError("This stock count has been cancelled.")

    lines_by_item = {line.item_id: line for line in count.lines.all()}
    for item_pk, counted_quantity in quantities.items():
        line = lines_by_item.get(item_pk)
        if line is None:
            raise ApplicationError("This item is not part of this stock count.")
        line.counted_quantity = counted_quantity
        line.full_clean()
        line.save(update_fields=["counted_quantity"])

    if count.status == StockCountStatus.DRAFT:
        count.status = StockCountStatus.IN_PROGRESS
        count.save(update_fields=["status", "updated_at"])
    return count


@transaction.atomic
def finalize_count(*, count, finalized_by=None):
    """Locks the StockCount row itself first (prevents a concurrent
    duplicate finalize — spec section 24), then locks each line's
    InventoryBalance while computing/applying its difference."""
    count = StockCount.objects.select_for_update().get(pk=count.pk)
    if count.status == StockCountStatus.COMPLETED:
        raise ApplicationError("This stock count has already been finalized.")
    if count.status == StockCountStatus.CANCELLED:
        raise ApplicationError("Cannot finalize a cancelled stock count.")

    lines = list(count.lines.select_related("item__product").all())
    if not lines:
        raise ApplicationError("Cannot finalize a stock count with no lines.")
    uncounted = [line for line in lines if line.counted_quantity is None]
    if uncounted:
        raise ApplicationError("Every line must have a counted quantity before finalizing.")

    for line in lines:
        balance = get_or_create_balance(warehouse=count.warehouse, item=line.item, for_update=True)
        expected = balance.on_hand_quantity
        difference = line.counted_quantity - expected
        line.expected_quantity = expected
        line.difference = difference
        line.save(update_fields=["expected_quantity", "difference"])

        if difference != 0:
            # A physical count correction is ground truth, not a normal
            # decrease request — it deliberately bypasses the
            # negative-stock policy check that a manual adjustment goes
            # through (spec section 24 makes no mention of that guard
            # applying here).
            movement_type = StockMovementType.ADJUSTMENT_IN if difference > 0 else StockMovementType.ADJUSTMENT_OUT
            _post_movement(
                tenant=count.tenant,
                warehouse=count.warehouse,
                item=line.item,
                balance=balance,
                movement_type=movement_type,
                quantity=difference,
                reference_type="stock_count",
                reference_id=str(count.public_id),
                reason="Stock count reconciliation",
            )

    count.status = StockCountStatus.COMPLETED
    count.finalized_by = finalized_by
    count.finalized_at = timezone.now()
    count.save(update_fields=["status", "finalized_by", "finalized_at", "updated_at"])
    logger.info("inventory.stock_count_finalized", extra={"count_id": count.pk})
    return count


@transaction.atomic
def cancel_count(*, count):
    count = StockCount.objects.select_for_update().get(pk=count.pk)
    if count.status == StockCountStatus.COMPLETED:
        raise ApplicationError("Cannot cancel a finalized stock count.")
    count.status = StockCountStatus.CANCELLED
    count.save(update_fields=["status", "updated_at"])
    return count
