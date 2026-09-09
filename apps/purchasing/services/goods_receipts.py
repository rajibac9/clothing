"""
GoodsReceipt service layer — the ONLY place, in the entire Purchasing
app, that inventory actually changes (Phase 10 spec sections 3, 20-31).
`post_goods_receipt()` calls `apps.inventory.services.receive_stock()`
(Phase 08) rather than touching InventoryBalance/StockMovement
directly — Purchasing never duplicates that logic (spec section 27's
explicit instruction #10).

RECEIPT CANCELLATION (spec section 31): a POSTED receipt is NOT
cancellable in this phase. Phase 08's StockMovement rows are immutable
by design (see apps/inventory/models/movement.py); safely reversing a
posted receipt would require either editing/deleting that history
(forbidden) or a proper compensating-movement/return-to-supplier
workflow this phase deliberately does not build (the spec's own
explicit fallback: "If the project architecture does not yet support
safe receipt reversal, keep POSTED non-cancellable... Do not invent
unsafe reversal logic."). A correction today is a manual stock
adjustment (Phase 08's `adjust_stock()`) with a reason referencing the
receipt — flagged in the Phase 10 report as a decision for Phase 11
(a real goods-return/receipt-reversal workflow).
"""

import logging

from decimal import Decimal

from django.db import transaction
from django.utils import timezone

from common.exceptions.exceptions import ApplicationError
from common.validators import validate_quantity_precision

from apps.inventory.services import receive_stock

from ..models import GoodsReceipt, GoodsReceiptLine, GoodsReceiptStatus, PurchaseOrder, PurchaseOrderLine, PurchaseOrderStatus

logger = logging.getLogger("erpfornepal.purchasing")


def _refresh_receiving_status(purchase_order):
    """Computed exclusively from line quantities (spec section 26) —
    never a user-facing action. Only ever called from within
    post_goods_receipt()'s own transaction, with the PO row already
    locked by the caller."""
    po_lines = list(purchase_order.lines.all())
    total_ordered = sum((line.quantity for line in po_lines), Decimal("0"))
    total_received = sum((line.received_quantity for line in po_lines), Decimal("0"))
    if total_received <= 0:
        return
    new_status = (
        PurchaseOrderStatus.RECEIVED if total_received >= total_ordered else PurchaseOrderStatus.PARTIALLY_RECEIVED
    )
    if purchase_order.status != new_status:
        purchase_order.status = new_status
        purchase_order.save(update_fields=["status", "updated_at"])


@transaction.atomic
def create_goods_receipt(
    *, tenant, purchase_order, warehouse=None, receipt_date=None, supplier_delivery_note="", received_by=None, notes="",
    idempotency_key="", lines,
):
    if idempotency_key:
        existing = GoodsReceipt.objects.filter(tenant=tenant, idempotency_key=idempotency_key).first()
        if existing is not None:
            return existing

    if purchase_order.tenant_id != tenant.id:
        raise ApplicationError("This purchase order does not belong to the current tenant.")
    if purchase_order.status not in PurchaseOrderStatus.receivable_statuses():
        raise ApplicationError(f"Cannot receive against a purchase order in status '{purchase_order.status}'.")

    warehouse = warehouse or purchase_order.warehouse
    if warehouse.business.tenant_id != tenant.id:
        raise ApplicationError("This warehouse does not belong to the current tenant.")

    if not lines:
        raise ApplicationError("A goods receipt must include at least one line.")

    from .numbering import next_document_number

    receipt_number = next_document_number(tenant=tenant, document_type="goods_receipt", prefix="GR")
    receipt = GoodsReceipt(
        tenant=tenant,
        purchase_order=purchase_order,
        warehouse=warehouse,
        receipt_number=receipt_number,
        receipt_date=receipt_date or timezone.now().date(),
        supplier_delivery_note=supplier_delivery_note,
        received_by=received_by,
        notes=notes,
        idempotency_key=idempotency_key,
    )
    receipt.full_clean(exclude=["tenant", "receipt_number"])
    receipt.save()

    seen_po_line_ids = set()
    for line_data in lines:
        po_line = line_data["purchase_order_line"]
        if po_line.purchase_order_id != purchase_order.id:
            raise ApplicationError("This purchase order line does not belong to the given purchase order.")
        if po_line.pk in seen_po_line_ids:
            raise ApplicationError("Duplicate purchase order line in this receipt.")
        seen_po_line_ids.add(po_line.pk)

        quantity = line_data["quantity"]
        if quantity <= 0:
            raise ApplicationError("Received quantity must be greater than zero.")
        remaining = po_line.remaining_quantity
        if quantity > remaining:
            raise ApplicationError(
                f"Cannot receive {quantity} for {po_line.product}; only {remaining} remains on this line "
                "(over-receiving is not allowed)."
            )
        validate_quantity_precision(quantity, po_line.product.unit)

        line = GoodsReceiptLine(
            goods_receipt=receipt,
            purchase_order_line=po_line,
            product=po_line.product,
            variant=po_line.variant,
            unit=po_line.product.unit,
            quantity=quantity,
            notes=line_data.get("notes", ""),
        )
        line.full_clean(exclude=["goods_receipt"])
        line.save()

    logger.info("purchasing.goods_receipt_created", extra={"receipt_id": receipt.pk, "purchase_order_id": purchase_order.pk})
    return receipt


@transaction.atomic
def update_goods_receipt(*, receipt, **fields):
    if receipt.status != GoodsReceiptStatus.DRAFT:
        raise ApplicationError(f"Cannot modify a receipt in status '{receipt.status}'.")
    for field, value in fields.items():
        setattr(receipt, field, value)
    receipt.full_clean(exclude=["tenant", "receipt_number"])
    receipt.save()
    logger.info("purchasing.goods_receipt_updated", extra={"receipt_id": receipt.pk})
    return receipt


@transaction.atomic
def post_goods_receipt(*, receipt, posted_by=None):
    """The one, critical Phase 08 integration point (spec sections 27,
    29-30). Locks the receipt, its PO, and every PO line it touches —
    in a fixed (sorted-by-pk) order, the same deadlock-avoidance
    discipline Phase 08's own complete_transfer() uses for its two
    warehouse balances — before calling receive_stock() once per line."""
    receipt = GoodsReceipt.objects.select_for_update().get(pk=receipt.pk)
    if receipt.status != GoodsReceiptStatus.DRAFT:
        raise ApplicationError(f"This receipt has already been {receipt.status} — it cannot be posted again.")

    purchase_order = PurchaseOrder.objects.select_for_update().get(pk=receipt.purchase_order_id)
    if purchase_order.status not in PurchaseOrderStatus.receivable_statuses():
        raise ApplicationError(f"Cannot post a receipt against a purchase order in status '{purchase_order.status}'.")

    lines = list(receipt.lines.select_related("purchase_order_line", "product", "variant").all())
    if not lines:
        raise ApplicationError("Cannot post a receipt with no lines.")

    po_line_ids = sorted({line.purchase_order_line_id for line in lines})
    locked_po_lines = {pol.pk: pol for pol in PurchaseOrderLine.objects.select_for_update().filter(pk__in=po_line_ids)}

    for line in lines:
        po_line = locked_po_lines[line.purchase_order_line_id]
        remaining = po_line.remaining_quantity
        if line.quantity > remaining:
            raise ApplicationError(
                f"Cannot receive {line.quantity} for {po_line.product}; only {remaining} remains "
                "(over-receiving is not allowed)."
            )

        receive_stock(
            warehouse=receipt.warehouse,
            product=po_line.product,
            variant=po_line.variant,
            quantity=line.quantity,
            performed_by=posted_by,
            reference_type="goods_receipt",
            reference_id=str(receipt.public_id),
            reason=f"Goods receipt {receipt.receipt_number} against {purchase_order.po_number}",
            idempotency_key=f"goods_receipt:{receipt.public_id}:{po_line.pk}",
        )

        po_line.received_quantity = po_line.received_quantity + line.quantity
        po_line.save(update_fields=["received_quantity", "updated_at"])

    receipt.status = GoodsReceiptStatus.POSTED
    receipt.posted_by = posted_by
    receipt.posted_at = timezone.now()
    receipt.save(update_fields=["status", "posted_by", "posted_at", "updated_at"])

    _refresh_receiving_status(purchase_order)

    logger.info(
        "purchasing.goods_receipt_posted", extra={"receipt_id": receipt.pk, "purchase_order_id": purchase_order.pk}
    )
    return receipt


@transaction.atomic
def cancel_goods_receipt(*, receipt):
    receipt = GoodsReceipt.objects.select_for_update().get(pk=receipt.pk)
    if receipt.status == GoodsReceiptStatus.POSTED:
        raise ApplicationError(
            "A posted goods receipt cannot be cancelled — inventory movements are immutable. "
            "Use a stock adjustment instead if a correction is needed."
        )
    if receipt.status == GoodsReceiptStatus.CANCELLED:
        raise ApplicationError("This receipt has already been cancelled.")
    receipt.status = GoodsReceiptStatus.CANCELLED
    receipt.save(update_fields=["status", "updated_at"])
    logger.info("purchasing.goods_receipt_cancelled", extra={"receipt_id": receipt.pk})
    return receipt
