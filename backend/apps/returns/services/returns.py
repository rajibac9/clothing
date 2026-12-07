"""
SalesReturn / SalesReturnLine service layer (Phase 15).

RETURN vs REFUND (spec's own central rule): this module owns the
RETURN workflow only — requesting, approving, receiving physical goods
back, rejecting, cancelling. The actual money movement is delegated
entirely to Phase 14's own `apps.payments.services` (`create_refund()`/
`process_refund()`) at `complete_return()`, the ONE place this module
touches money. No `ReturnPayment`, no duplicate refund ledger.

QUANTITY CLAIMING (mirrors Phase 08's StockReservation reserve/release
shape, spec's own concurrency requirement): `add_return_line()` locks
the target `SalesOrderLine` and, under that lock, checks `quantity <=
remaining_returnable_quantity` (= fulfilled - already-returned) before
incrementing `SalesOrderLine.returned_quantity` — the claim happens
immediately, not deferred to RECEIVED, so two concurrent returns
against the same line's last unit can never both succeed.
`remove_return_line()`/rejecting/cancelling a return (before RECEIVED)
releases that same claim back.

INVENTORY (Phase 08 reused, never bypassed): `receive_return()` is the
ONE place `apps.inventory.services.return_stock()` is called, once per
RESTOCKABLE line — a non-restockable line (damaged/defective) is still
refunded in full but never added back to sellable stock.

REFUND VALUE (spec's own explicit requirement): computed from the
HISTORICAL `SalesOrderLine.line_total` snapshot, proportional to the
quantity being returned — never from the product's current price.
"""

import logging
from decimal import ROUND_HALF_UP, Decimal

from django.db import transaction
from django.db.models import Sum
from django.utils import timezone

from common.exceptions.exceptions import ApplicationError

from apps.inventory.services import return_stock
from apps.payments.models import TransactionStatus, TransactionType
from apps.payments.selectors import get_payment_for_sales_order
from apps.payments.services import calculate_refundable_amount, create_refund, process_refund
from apps.sales.models import SalesOrderLine

from ..models import ReturnStatus, SalesReturn, SalesReturnLine
from .numbering import next_return_number

logger = logging.getLogger("erpfornepal.returns")

FOUR_PLACES = Decimal("0.0001")

VALID_RETURN_TRANSITIONS = {
    ReturnStatus.DRAFT: {ReturnStatus.REQUESTED, ReturnStatus.CANCELLED},
    ReturnStatus.REQUESTED: {ReturnStatus.APPROVED, ReturnStatus.REJECTED, ReturnStatus.CANCELLED},
    ReturnStatus.APPROVED: {ReturnStatus.RECEIVED, ReturnStatus.CANCELLED},
    ReturnStatus.RECEIVED: {ReturnStatus.COMPLETED},
    ReturnStatus.COMPLETED: set(),
    ReturnStatus.REJECTED: set(),
    ReturnStatus.CANCELLED: set(),
}


def _require_editable(sales_return):
    if sales_return.status != ReturnStatus.DRAFT:
        raise ApplicationError(f"Lines cannot be changed while the return is '{sales_return.status}'.")


def _transition(*, sales_return, to_status):
    sales_return = SalesReturn.objects.select_for_update().get(pk=sales_return.pk)
    allowed = VALID_RETURN_TRANSITIONS.get(sales_return.status, set())
    if to_status not in allowed:
        raise ApplicationError(f"Cannot move a return from '{sales_return.status}' to '{to_status}'.")
    return sales_return


def calculate_return_line_refund_amount(*, sales_order_line, quantity):
    """Proportional share of the line's already-frozen `line_total`
    (spec's own requirement — HISTORICAL price/discount/tax, never the
    product's current price). Never re-derives discount/tax separately:
    `line_total` already folds both in exactly once (see
    apps.sales.services.calculations)."""
    if sales_order_line.quantity <= 0:
        return Decimal("0")
    share = sales_order_line.line_total * (Decimal(quantity) / sales_order_line.quantity)
    return share.quantize(FOUR_PLACES, rounding=ROUND_HALF_UP)


def _recalculate_return_total(sales_return):
    # Deliberately NOT `sales_return.lines.all()` — if the caller's
    # `sales_return` came from a queryset with `.prefetch_related("lines"
    # ...)` (every detail-view lookup does), that related manager's `.all()`
    # returns its ALREADY-CACHED (and, immediately after adding/removing a
    # line, now stale) result instead of re-querying. A fresh, explicit
    # queryset against the FK sidesteps that cache entirely.
    total = SalesReturnLine.objects.filter(sales_return_id=sales_return.pk).aggregate(total=Sum("refund_amount"))["total"] or Decimal("0")
    sales_return.total_refund_amount = total
    sales_return.save(update_fields=["total_refund_amount", "updated_at"])
    return sales_return


@transaction.atomic
def _claim_line_quantity(*, sales_order_line, quantity):
    line = SalesOrderLine.objects.select_for_update().get(pk=sales_order_line.pk)
    if quantity > line.remaining_returnable_quantity:
        raise ApplicationError(
            f"Cannot return {quantity} — only {line.remaining_returnable_quantity} of this line remains returnable."
        )
    line.returned_quantity = line.returned_quantity + quantity
    line.full_clean()
    line.save(update_fields=["returned_quantity", "updated_at"])
    return line


@transaction.atomic
def _release_line_quantity(*, sales_order_line_id, quantity):
    line = SalesOrderLine.objects.select_for_update().get(pk=sales_order_line_id)
    line.returned_quantity = max(Decimal("0"), line.returned_quantity - quantity)
    line.save(update_fields=["returned_quantity", "updated_at"])
    return line


@transaction.atomic
def create_sales_return(*, tenant, sales_order, warehouse=None, created_by=None, notes="", idempotency_key="", lines=None):
    if idempotency_key:
        existing = SalesReturn.objects.filter(tenant=tenant, idempotency_key=idempotency_key).first()
        if existing is not None:
            return existing

    if sales_order.tenant_id != tenant.id:
        raise ApplicationError("This sales order does not belong to the current tenant.")

    sales_return = SalesReturn(
        tenant=tenant,
        sales_order=sales_order,
        warehouse=warehouse or sales_order.warehouse,
        return_number=next_return_number(tenant=tenant),
        created_by=created_by,
        notes=notes,
        idempotency_key=idempotency_key,
    )
    sales_return.full_clean(exclude=["tenant", "return_number"])
    sales_return.save()

    for line_data in lines or []:
        add_return_line(sales_return=sales_return, **line_data)

    logger.info("returns.return_created", extra={"return_id": sales_return.pk, "sales_order_id": sales_order.pk})
    return sales_return


@transaction.atomic
def add_return_line(*, sales_return, sales_order_line, quantity, reason, is_restockable=True, condition_notes=""):
    _require_editable(sales_return)
    if sales_order_line.sales_order_id != sales_return.sales_order_id:
        raise ApplicationError("This line does not belong to the sales order being returned.")

    _claim_line_quantity(sales_order_line=sales_order_line, quantity=quantity)
    refund_amount = calculate_return_line_refund_amount(sales_order_line=sales_order_line, quantity=quantity)

    line = SalesReturnLine(
        sales_return=sales_return,
        sales_order_line=sales_order_line,
        reason=reason,
        quantity=quantity,
        is_restockable=is_restockable,
        condition_notes=condition_notes,
        refund_amount=refund_amount,
    )
    line.full_clean()
    line.save()
    _recalculate_return_total(sales_return)
    logger.info("returns.return_line_added", extra={"return_id": sales_return.pk, "line_id": line.pk, "quantity": str(quantity)})
    return line


@transaction.atomic
def remove_return_line(*, line):
    sales_return = line.sales_return
    _require_editable(sales_return)
    _release_line_quantity(sales_order_line_id=line.sales_order_line_id, quantity=line.quantity)
    line.delete()
    _recalculate_return_total(sales_return)
    logger.info("returns.return_line_removed", extra={"return_id": sales_return.pk})


@transaction.atomic
def submit_return(*, sales_return, actor=None):
    sales_return = _transition(sales_return=sales_return, to_status=ReturnStatus.REQUESTED)
    if not sales_return.lines.exists():
        raise ApplicationError("Cannot submit a return with no lines.")
    sales_return.status = ReturnStatus.REQUESTED
    sales_return.requested_by = actor
    sales_return.requested_at = timezone.now()
    sales_return.save(update_fields=["status", "requested_by", "requested_at", "updated_at"])
    logger.info("returns.return_submitted", extra={"return_id": sales_return.pk})
    return sales_return


@transaction.atomic
def approve_return(*, sales_return, approved_by=None):
    sales_return = _transition(sales_return=sales_return, to_status=ReturnStatus.APPROVED)
    sales_return.status = ReturnStatus.APPROVED
    sales_return.approved_by = approved_by
    sales_return.approved_at = timezone.now()
    sales_return.save(update_fields=["status", "approved_by", "approved_at", "updated_at"])
    logger.info("returns.return_approved", extra={"return_id": sales_return.pk})
    return sales_return


@transaction.atomic
def reject_return(*, sales_return, rejected_by=None, rejection_reason=""):
    if not rejection_reason:
        raise ApplicationError("A rejection reason is required.")
    sales_return = _transition(sales_return=sales_return, to_status=ReturnStatus.REJECTED)
    for line in sales_return.lines.all():
        _release_line_quantity(sales_order_line_id=line.sales_order_line_id, quantity=line.quantity)
    sales_return.status = ReturnStatus.REJECTED
    sales_return.rejected_by = rejected_by
    sales_return.rejected_at = timezone.now()
    sales_return.rejection_reason = rejection_reason
    sales_return.save(update_fields=["status", "rejected_by", "rejected_at", "rejection_reason", "updated_at"])
    logger.info("returns.return_rejected", extra={"return_id": sales_return.pk})
    return sales_return


@transaction.atomic
def cancel_return(*, sales_return, cancelled_by=None):
    sales_return = _transition(sales_return=sales_return, to_status=ReturnStatus.CANCELLED)
    for line in sales_return.lines.all():
        _release_line_quantity(sales_order_line_id=line.sales_order_line_id, quantity=line.quantity)
    sales_return.status = ReturnStatus.CANCELLED
    sales_return.cancelled_by = cancelled_by
    sales_return.cancelled_at = timezone.now()
    sales_return.save(update_fields=["status", "cancelled_by", "cancelled_at", "updated_at"])
    logger.info("returns.return_cancelled", extra={"return_id": sales_return.pk})
    return sales_return


@transaction.atomic
def receive_return(*, sales_return, received_by=None):
    """The ONE place Phase 08's `return_stock()` is called — once per
    RESTOCKABLE line. `returned_quantity` was already claimed at
    `add_return_line()` time; this step is purely the physical event."""
    sales_return = _transition(sales_return=sales_return, to_status=ReturnStatus.RECEIVED)

    for line in sales_return.lines.select_related("sales_order_line__product", "sales_order_line__variant").all():
        if not line.is_restockable:
            continue
        so_line = line.sales_order_line
        return_stock(
            warehouse=sales_return.warehouse,
            product=so_line.product,
            variant=so_line.variant,
            quantity=line.quantity,
            performed_by=received_by,
            reference_type="sales_return",
            reference_id=str(sales_return.public_id),
            reason=f"Return {sales_return.return_number}",
            idempotency_key=f"return-receive-{sales_return.pk}-{line.pk}",
        )

    sales_return.status = ReturnStatus.RECEIVED
    sales_return.received_by = received_by
    sales_return.received_at = timezone.now()
    sales_return.save(update_fields=["status", "received_by", "received_at", "updated_at"])
    logger.info("returns.return_received", extra={"return_id": sales_return.pk})
    return sales_return


def _issue_return_refund(*, sales_return, actor):
    """Greedily consumes each successful PAYMENT transaction's own
    remaining refundable amount (spec section 33's per-transaction
    limit) until the full return amount is covered — correctly handles
    a split-tender original sale without inventing any new model.
    Raises if the sales order's payment history can't cover it, rather
    than silently under-refunding."""
    if sales_return.total_refund_amount <= 0:
        return []

    payment = get_payment_for_sales_order(sales_return.sales_order)
    if payment is None:
        raise ApplicationError("This sales order has no payment to refund against.")

    remaining = sales_return.total_refund_amount
    refund_txns = []
    candidates = payment.transactions.filter(transaction_type=TransactionType.PAYMENT, status=TransactionStatus.SUCCESS).order_by("initiated_at")
    for txn in candidates:
        if remaining <= 0:
            break
        refundable = calculate_refundable_amount(txn)
        if refundable <= 0:
            continue
        take = min(refundable, remaining)
        refund_txn = create_refund(
            original_transaction=txn,
            amount=take,
            reason=f"Sales return {sales_return.return_number}",
            created_by=actor,
            idempotency_key=f"return-refund-{sales_return.pk}-{txn.pk}",
        )
        refund_txn = process_refund(refund_transaction=refund_txn)
        refund_txns.append(refund_txn)
        remaining -= take

    if remaining > 0:
        raise ApplicationError(
            f"Only {sales_return.total_refund_amount - remaining} of {sales_return.total_refund_amount} could be "
            "refunded — this sales order's payment history does not have enough refundable balance left."
        )
    return refund_txns


@transaction.atomic
def complete_return(*, sales_return, actor=None):
    """The ONE place this module touches money — delegates entirely to
    Phase 14's own `create_refund()`/`process_refund()` (spec's own
    explicit instruction: reuse the existing refund mechanism directly,
    never a new ReturnPayment/duplicate refund table)."""
    sales_return = _transition(sales_return=sales_return, to_status=ReturnStatus.COMPLETED)
    _issue_return_refund(sales_return=sales_return, actor=actor)
    sales_return.status = ReturnStatus.COMPLETED
    sales_return.completed_at = timezone.now()
    sales_return.save(update_fields=["status", "completed_at", "updated_at"])
    logger.info("returns.return_completed", extra={"return_id": sales_return.pk, "refund_amount": str(sales_return.total_refund_amount)})
    return sales_return
