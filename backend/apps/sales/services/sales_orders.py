"""
SalesOrder service layer — creation (with the customer/address snapshot
capture), header updates, and the USER-DRIVEN lifecycle (confirm/
cancel/close). See services/fulfillment.py for the separate,
SYSTEM-driven PARTIALLY_FULFILLED/FULFILLED transitions.

CONFIRMING RESERVES STOCK, UNCONDITIONALLY (spec sections 27-29): every
line's full ordered quantity is reserved via Phase 08's `reserve_stock()`
the moment an order is confirmed — never optional, never deferred to
fulfillment time. If ANY line has insufficient available stock, the
whole confirm fails atomically and nothing is reserved (the reservation
attempts for earlier lines in the same transaction roll back too) — an
order is either fully backed by real, committed stock the moment it
becomes CONFIRMED, or it stays DRAFT. Each reservation is tagged
`reference_type="sales_order_line", reference_id=str(line.pk)` — Phase
08's own generic reference mechanism — so fulfillment/cancellation can
look it back up without a new FK anywhere.

CUSTOMER STATUS POLICY (spec section 44, a deliberately chosen and
documented behavior): a NEW sales order may not be created for a
SUSPENDED or ARCHIVED customer. INACTIVE customers are NOT blocked —
spec section 44 names only SUSPENDED/ARCHIVED explicitly. Anonymous
(customer=None) orders are always allowed regardless.
"""

import logging
from decimal import Decimal

from django.db import transaction
from django.utils import timezone

from common.exceptions.exceptions import ApplicationError

from apps.customers.models import CustomerStatus
from apps.inventory.models import ReservationStatus, StockReservation
from apps.inventory.services import release_reservation, reserve_stock

from ..models import OrderSource, SalesOrder, SalesOrderStatus
from .calculations import calculate_sales_order_totals
from .numbering import next_sales_order_number
from .sales_order_lines import add_sales_order_line

logger = logging.getLogger("erpfornepal.sales")

BLOCKED_CUSTOMER_STATUSES = {CustomerStatus.SUSPENDED, CustomerStatus.ARCHIVED}

# User-facing transitions only (spec section 5). PARTIALLY_FULFILLED and
# FULFILLED are deliberately absent as VALUES — nothing here ever
# transitions INTO them; that's exclusively
# services/fulfillment.py:_refresh_fulfillment_status()'s job.
VALID_SO_TRANSITIONS = {
    SalesOrderStatus.DRAFT: {SalesOrderStatus.CONFIRMED, SalesOrderStatus.CANCELLED},
    SalesOrderStatus.CONFIRMED: {SalesOrderStatus.CANCELLED},
    SalesOrderStatus.PROCESSING: {SalesOrderStatus.CANCELLED},
    SalesOrderStatus.PARTIALLY_FULFILLED: set(),
    SalesOrderStatus.FULFILLED: {SalesOrderStatus.CLOSED},
    SalesOrderStatus.CANCELLED: set(),
    SalesOrderStatus.CLOSED: set(),
}

ALWAYS_EDITABLE_FIELDS = {"notes", "internal_notes", "source"}


def _validate_relationship(*, tenant, customer, warehouse, branch):
    if customer is not None:
        if customer.tenant_id != tenant.id:
            raise ApplicationError("This customer does not belong to the current tenant.")
        if customer.status in BLOCKED_CUSTOMER_STATUSES:
            raise ApplicationError(f"Cannot create a sales order for a '{customer.status}' customer.")
    if warehouse.business.tenant_id != tenant.id:
        raise ApplicationError("This warehouse does not belong to the current tenant.")
    if branch is not None and branch.business_id != warehouse.business_id:
        raise ApplicationError("This branch does not belong to the same business as the warehouse.")


def _address_snapshot(customer, address_type):
    address = customer.addresses.filter(address_type=address_type, is_primary=True, is_active=True).first()
    if address is None:
        return {}
    return {
        "recipient_name": address.recipient_name,
        "address_line_1": address.address_line_1,
        "address_line_2": address.address_line_2,
        "city": address.city,
        "state_province": address.state_province,
        "postal_code": address.postal_code,
        "country": address.country,
        "phone": address.phone,
    }


def _snapshot_customer(order, customer):
    if customer is None:
        return
    order.customer_name_snapshot = customer.display_name
    order.customer_email_snapshot = customer.email
    order.customer_phone_snapshot = customer.mobile_phone or customer.phone
    order.billing_address_snapshot = _address_snapshot(customer, "billing")
    order.shipping_address_snapshot = _address_snapshot(customer, "shipping")


def _transition(sales_order, new_status):
    allowed = VALID_SO_TRANSITIONS.get(sales_order.status, set())
    if new_status not in allowed:
        raise ApplicationError(f"Cannot move a sales order from '{sales_order.status}' to '{new_status}'.")


@transaction.atomic
def create_sales_order(
    *,
    tenant,
    warehouse,
    customer=None,
    branch=None,
    created_by=None,
    order_date=None,
    currency,
    discount_amount=None,
    tax_amount=None,
    shipping_amount=None,
    other_charges=None,
    customer_reference="",
    notes="",
    internal_notes="",
    applied_coupon_code="",
    lines=None,
    source="",
    request_key=None,
):
    _validate_relationship(tenant=tenant, customer=customer, warehouse=warehouse, branch=branch)
    order_number = next_sales_order_number(tenant=tenant)

    sales_order = SalesOrder(
        tenant=tenant,
        customer=customer,
        branch=branch,
        warehouse=warehouse,
        order_number=order_number,
        order_date=order_date or timezone.now().date(),
        currency=currency,
        discount_amount=discount_amount or Decimal("0"),
        tax_amount=tax_amount or Decimal("0"),
        shipping_amount=shipping_amount or Decimal("0"),
        other_charges=other_charges or Decimal("0"),
        customer_reference=customer_reference,
        notes=notes,
        internal_notes=internal_notes,
        applied_coupon_code=applied_coupon_code.strip().upper() if applied_coupon_code else "",
        created_by=created_by,
        source=source,
        request_key=request_key,
    )
    _snapshot_customer(sales_order, customer)
    sales_order.full_clean(exclude=["tenant", "order_number"])
    sales_order.save()

    for line_data in lines or []:
        add_sales_order_line(sales_order=sales_order, **line_data)

    calculate_sales_order_totals(sales_order=sales_order)
    logger.info("sales.so_created", extra={"sales_order_id": sales_order.pk, "tenant_id": tenant.pk})
    return sales_order


@transaction.atomic
def update_sales_order(*, sales_order, warehouse=..., branch=..., **fields):
    if sales_order.status in (SalesOrderStatus.CANCELLED, SalesOrderStatus.CLOSED):
        raise ApplicationError(f"A '{sales_order.status}' sales order cannot be modified.")

    restricted = (set(fields) | ({"warehouse"} if warehouse is not ... else set()) | ({"branch"} if branch is not ... else set())) - ALWAYS_EDITABLE_FIELDS
    if restricted and not sales_order.is_editable:
        raise ApplicationError(f"Only notes can be changed while the sales order is '{sales_order.status}'.")

    if warehouse is not ...:
        if warehouse.business.tenant_id != sales_order.tenant_id:
            raise ApplicationError("This warehouse does not belong to the current tenant.")
        sales_order.warehouse = warehouse
    if branch is not ...:
        if branch is not None and branch.business_id != sales_order.warehouse.business_id:
            raise ApplicationError("This branch does not belong to the same business as the warehouse.")
        sales_order.branch = branch

    if "source" in fields and sales_order.source in OrderSource.automatic() and fields["source"] != sales_order.source:
        raise ApplicationError("The website and the till say this themselves; it can't be changed.")

    recalculate = bool(set(fields) & {"discount_amount", "tax_amount", "shipping_amount", "other_charges"})
    for field, value in fields.items():
        setattr(sales_order, field, value)

    sales_order.full_clean(exclude=["tenant", "order_number"])
    sales_order.save()

    if recalculate:
        calculate_sales_order_totals(sales_order=sales_order)

    logger.info("sales.so_updated", extra={"sales_order_id": sales_order.pk})
    return sales_order


@transaction.atomic
def confirm_sales_order(*, sales_order, confirmed_by=None):
    so = SalesOrder.objects.select_for_update().get(pk=sales_order.pk)
    if not so.lines.exists():
        raise ApplicationError("Cannot confirm a sales order with no lines.")
    _transition(so, SalesOrderStatus.CONFIRMED)

    for line in so.lines.all():
        reserve_stock(
            tenant=so.tenant,
            warehouse=so.warehouse,
            quantity=line.quantity,
            product=line.product,
            variant=line.variant,
            reserved_by=confirmed_by,
            reference_type="sales_order_line",
            reference_id=str(line.pk),
        )

    so.status = SalesOrderStatus.CONFIRMED
    so.confirmed_by = confirmed_by
    so.confirmed_at = timezone.now()
    so.save(update_fields=["status", "confirmed_by", "confirmed_at", "updated_at"])
    logger.info("sales.so_confirmed", extra={"sales_order_id": so.pk})
    return so


@transaction.atomic
def cancel_sales_order(*, sales_order, cancelled_by=None):
    so = SalesOrder.objects.select_for_update().get(pk=sales_order.pk)
    if so.status not in SalesOrderStatus.cancellable_statuses():
        raise ApplicationError(
            f"Cannot cancel a sales order in status '{so.status}' — quantities may already have been fulfilled."
        )
    from apps.shipping.services.parcels import refuse_cancel_if_sent  # shipping is built on sales

    refuse_cancel_if_sent(so)

    line_ids = [str(pk) for pk in so.lines.values_list("pk", flat=True)]
    reservations = StockReservation.objects.filter(
        reference_type="sales_order_line", reference_id__in=line_ids, status=ReservationStatus.ACTIVE
    )
    for reservation in reservations:
        release_reservation(reservation=reservation, released_by=cancelled_by)

    so.status = SalesOrderStatus.CANCELLED
    so.cancelled_by = cancelled_by
    so.cancelled_at = timezone.now()
    so.save(update_fields=["status", "cancelled_by", "cancelled_at", "updated_at"])
    logger.info("sales.so_cancelled", extra={"sales_order_id": so.pk})
    return so


@transaction.atomic
def close_sales_order(*, sales_order, closed_by=None):
    so = SalesOrder.objects.select_for_update().get(pk=sales_order.pk)
    _transition(so, SalesOrderStatus.CLOSED)
    so.status = SalesOrderStatus.CLOSED
    so.closed_by = closed_by
    so.closed_at = timezone.now()
    so.save(update_fields=["status", "closed_by", "closed_at", "updated_at"])
    logger.info("sales.so_closed", extra={"sales_order_id": so.pk})
    return so
