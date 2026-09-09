"""
PurchaseOrder service layer — creation, header updates, and the
USER-DRIVEN lifecycle (submit/approve/send/cancel/close). See
services/goods_receipts.py for the separate, SYSTEM-driven
PARTIALLY_RECEIVED/RECEIVED transitions — those are never reachable
through `transition_status()` below (Phase 10 spec section 6's own
lifecycle notes).
"""

import logging
from decimal import Decimal

from django.db import transaction
from django.utils import timezone

from common.exceptions.exceptions import ApplicationError

from ..models import PurchaseOrder, PurchaseOrderStatus
from .calculations import calculate_purchase_order_totals
from .purchase_order_lines import add_purchase_order_line

logger = logging.getLogger("erpfornepal.purchasing")

# User-facing transitions only (spec section 7). PARTIALLY_RECEIVED and
# RECEIVED are deliberately absent as VALUES here — nothing in this
# table ever transitions INTO them; they're computed exclusively by
# services/goods_receipts.py:_refresh_receiving_status().
VALID_PO_TRANSITIONS = {
    PurchaseOrderStatus.DRAFT: {PurchaseOrderStatus.SUBMITTED, PurchaseOrderStatus.CANCELLED},
    PurchaseOrderStatus.SUBMITTED: {PurchaseOrderStatus.APPROVED, PurchaseOrderStatus.CANCELLED},
    PurchaseOrderStatus.APPROVED: {PurchaseOrderStatus.SENT, PurchaseOrderStatus.CANCELLED},
    PurchaseOrderStatus.SENT: {PurchaseOrderStatus.CANCELLED},
    PurchaseOrderStatus.PARTIALLY_RECEIVED: set(),
    PurchaseOrderStatus.RECEIVED: {PurchaseOrderStatus.CLOSED},
    PurchaseOrderStatus.CANCELLED: set(),
    PurchaseOrderStatus.CLOSED: set(),
}

# Header fields that remain editable even once the PO has left DRAFT —
# notes are never "commercial commitment" data (spec section 32).
ALWAYS_EDITABLE_FIELDS = {"notes", "internal_notes"}


def _validate_relationship(*, tenant, supplier, warehouse):
    if supplier.tenant_id != tenant.id:
        raise ApplicationError("This supplier does not belong to the current tenant.")
    if warehouse.business.tenant_id != tenant.id:
        raise ApplicationError("This warehouse does not belong to the current tenant.")


def _transition(purchase_order, new_status):
    allowed = VALID_PO_TRANSITIONS.get(purchase_order.status, set())
    if new_status not in allowed:
        raise ApplicationError(f"Cannot move a purchase order from '{purchase_order.status}' to '{new_status}'.")


@transaction.atomic
def create_purchase_order(
    *,
    tenant,
    supplier,
    warehouse,
    created_by=None,
    order_date=None,
    expected_delivery_date=None,
    supplier_reference="",
    currency=None,
    discount_amount=Decimal("0"),
    tax_amount=Decimal("0"),
    shipping_amount=Decimal("0"),
    other_charges=Decimal("0"),
    notes="",
    internal_notes="",
    lines=None,
):
    _validate_relationship(tenant=tenant, supplier=supplier, warehouse=warehouse)
    currency = currency or supplier.effective_currency

    from .numbering import next_document_number

    po_number = next_document_number(tenant=tenant, document_type="purchase_order", prefix="PO")

    purchase_order = PurchaseOrder(
        tenant=tenant,
        supplier=supplier,
        warehouse=warehouse,
        po_number=po_number,
        order_date=order_date or timezone.now().date(),
        expected_delivery_date=expected_delivery_date,
        supplier_reference=supplier_reference,
        currency=currency,
        discount_amount=discount_amount,
        tax_amount=tax_amount,
        shipping_amount=shipping_amount,
        other_charges=other_charges,
        notes=notes,
        internal_notes=internal_notes,
        created_by=created_by,
    )
    purchase_order.full_clean(exclude=["tenant", "po_number"])
    purchase_order.save()

    for line_data in lines or []:
        add_purchase_order_line(purchase_order=purchase_order, **line_data)

    calculate_purchase_order_totals(purchase_order=purchase_order)
    logger.info("purchasing.po_created", extra={"purchase_order_id": purchase_order.pk, "tenant_id": tenant.pk})
    return purchase_order


@transaction.atomic
def update_purchase_order(*, purchase_order, warehouse=..., **fields):
    """Commercial header fields (warehouse, dates, reference, currency,
    header charges) are only changeable while DRAFT; notes/internal_notes
    are always changeable except on a terminal PO (spec section 32)."""
    if purchase_order.status in (PurchaseOrderStatus.CANCELLED, PurchaseOrderStatus.CLOSED):
        raise ApplicationError(f"A '{purchase_order.status}' purchase order cannot be modified.")

    restricted_fields = (set(fields) | ({"warehouse"} if warehouse is not ... else set())) - ALWAYS_EDITABLE_FIELDS
    if restricted_fields and purchase_order.status not in PurchaseOrderStatus.editable_statuses():
        raise ApplicationError(
            f"Only notes can be changed while the purchase order is '{purchase_order.status}'."
        )

    if warehouse is not ...:
        if warehouse.business.tenant_id != purchase_order.tenant_id:
            raise ApplicationError("This warehouse does not belong to the current tenant.")
        purchase_order.warehouse = warehouse

    recalculate = bool(set(fields) & {"discount_amount", "tax_amount", "shipping_amount", "other_charges"})
    for field, value in fields.items():
        setattr(purchase_order, field, value)

    purchase_order.full_clean(exclude=["tenant", "po_number"])
    purchase_order.save()

    if recalculate:
        calculate_purchase_order_totals(purchase_order=purchase_order)

    logger.info("purchasing.po_updated", extra={"purchase_order_id": purchase_order.pk})
    return purchase_order


@transaction.atomic
def submit_purchase_order(*, purchase_order, submitted_by=None):
    po = PurchaseOrder.objects.select_for_update().get(pk=purchase_order.pk)
    if not po.lines.exists():
        raise ApplicationError("Cannot submit a purchase order with no lines.")
    _transition(po, PurchaseOrderStatus.SUBMITTED)
    po.status = PurchaseOrderStatus.SUBMITTED
    po.submitted_by = submitted_by
    po.submitted_at = timezone.now()
    po.save(update_fields=["status", "submitted_by", "submitted_at", "updated_at"])
    logger.info("purchasing.po_submitted", extra={"purchase_order_id": po.pk})
    return po


@transaction.atomic
def approve_purchase_order(*, purchase_order, approved_by=None):
    po = PurchaseOrder.objects.select_for_update().get(pk=purchase_order.pk)
    _transition(po, PurchaseOrderStatus.APPROVED)
    po.status = PurchaseOrderStatus.APPROVED
    po.approved_by = approved_by
    po.approved_at = timezone.now()
    po.save(update_fields=["status", "approved_by", "approved_at", "updated_at"])
    logger.info("purchasing.po_approved", extra={"purchase_order_id": po.pk})
    return po


@transaction.atomic
def send_purchase_order(*, purchase_order, sent_by=None):
    po = PurchaseOrder.objects.select_for_update().get(pk=purchase_order.pk)
    _transition(po, PurchaseOrderStatus.SENT)
    po.status = PurchaseOrderStatus.SENT
    po.sent_by = sent_by
    po.sent_at = timezone.now()
    po.save(update_fields=["status", "sent_by", "sent_at", "updated_at"])
    logger.info("purchasing.po_sent", extra={"purchase_order_id": po.pk})
    return po


@transaction.atomic
def cancel_purchase_order(*, purchase_order, cancelled_by=None):
    po = PurchaseOrder.objects.select_for_update().get(pk=purchase_order.pk)
    if po.status not in PurchaseOrderStatus.cancellable_statuses():
        raise ApplicationError(
            f"Cannot cancel a purchase order in status '{po.status}' — quantities may already have been received."
        )
    po.status = PurchaseOrderStatus.CANCELLED
    po.cancelled_by = cancelled_by
    po.cancelled_at = timezone.now()
    po.save(update_fields=["status", "cancelled_by", "cancelled_at", "updated_at"])
    logger.info("purchasing.po_cancelled", extra={"purchase_order_id": po.pk})
    return po


@transaction.atomic
def close_purchase_order(*, purchase_order, closed_by=None):
    po = PurchaseOrder.objects.select_for_update().get(pk=purchase_order.pk)
    _transition(po, PurchaseOrderStatus.CLOSED)
    po.status = PurchaseOrderStatus.CLOSED
    po.closed_by = closed_by
    po.closed_at = timezone.now()
    po.save(update_fields=["status", "closed_by", "closed_at", "updated_at"])
    logger.info("purchasing.po_closed", extra={"purchase_order_id": po.pk})
    return po
