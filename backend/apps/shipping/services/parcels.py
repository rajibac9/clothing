"""
Sending an order with a courier.

Not every courier can be asked "did you already get this?", so the danger is a
parcel booked twice. The order is therefore claimed in the database BEFORE the
courier is asked, in its own transaction, and one parcel per order is a
database rule. If the courier's answer is lost, the parcel becomes "unsure" and
stays claimed until it is found there by our reference, or a person has looked
at the courier's own website.
"""

import logging
import re
from datetime import timedelta
from decimal import Decimal

from django.conf import settings
from django.db import IntegrityError, transaction
from django.db.models import Q
from django.utils import timezone

from common.exceptions.exceptions import ApplicationError

from apps.sales.models import SalesOrder, SalesOrderStatus
from apps.sales.services import create_sales_fulfillment, post_sales_fulfillment

from ..couriers import COURIERS, CourierRefused, CourierUnsure, courier_for
from ..models import CourierBranch, Shipment, ShipmentState, ShopCourier

logger = logging.getLogger("erpfornepal.shipping")

S = ShipmentState
CENT = Decimal("0.01")
OPEN = [S.BOOKED, S.MOVING]
CHECK_EVERY = timedelta(minutes=30)
STOP_CHECKING_AFTER = timedelta(days=60)
CHECKS_PER_ROUND = 5
STUCK_AFTER = timedelta(minutes=2)
MOBILE = re.compile(r"(?:00977|\+?977)?(9[678]\d{8})")


def mobile(value):
    match = MOBILE.fullmatch(re.sub(r"[\s().-]", "", str(value or "")))
    return match.group(1) if match else None


def cash_to_collect(order):
    """What is still owed on it. Never typed by hand: the rider asks for exactly this."""
    payment = getattr(order, "payment", None)
    owed = order.total_amount - (payment.amount_paid - payment.amount_refunded if payment else 0)
    return max(owed, Decimal(0)).quantize(CENT)


def pin_of(order):
    """The door, where the shopper pinned it on the map."""
    to = order.shipping_address_snapshot or {}
    return {k: to[k] for k in ("latitude", "longitude")} if to.get("latitude") and to.get("longitude") else None


def map_link(order):
    """Opens the rider's own map app on the door. Goes in the note, which every courier has."""
    pin = pin_of(order)
    return f"Map: https://www.google.com/maps?q={pin['latitude']},{pin['longitude']}" if pin else ""


def why_not_sendable(order):
    online = getattr(order, "online_order", None)
    if online and online.stage == "received":
        return "Call the shopper and confirm the order first."
    if online and online.stage == "unpaid":
        return "The shopper has not paid yet."
    if online and online.payment_method in ("advance", "fonepay") and not online.paid:
        return "This shopper pays before it is sent. Record the payment on the sales order first."
    if order.status not in SalesOrderStatus.fulfillable_statuses():
        return f"An order that is {order.get_status_display().lower()} can't be sent."
    if order.currency != "NPR":
        return "Couriers here only collect rupees."
    return None


def senders(tenant):
    """The couriers this shop can really use now."""
    return [s for s in ShopCourier.objects.filter(tenant=tenant, is_active=True).order_by("courier") if courier_for(s.courier).configured()]


def _must_be_live():
    if not settings.COURIERS_LIVE:
        raise ApplicationError("Real deliveries are switched off on this server, so nothing was sent.")


def _reference(order):
    """Every shop shares one courier account, and each shop has an order 000001."""
    base = f"{order.tenant.public_id.hex[:6].upper()}-{order.order_number}"
    tries = order.shipments.count()
    return f"{base}-{tries + 1}" if tries else base


@transaction.atomic
def _claim(*, order, actor, data):
    order = SalesOrder.objects.select_for_update(of=("self",)).select_related("tenant").get(pk=order.pk)
    if order.shipments.filter(state__in=S.active()).exists():
        raise ApplicationError("This order already has a parcel.")
    problem = why_not_sendable(order)
    if problem:
        raise ApplicationError(problem)
    sender = next((s for s in senders(order.tenant) if s.courier == data["courier"]), None)
    if sender is None:
        raise ApplicationError("This courier is not set up for this shop.")
    if courier_for(sender.courier).needs_source_branch and not sender.source_branch:
        raise ApplicationError("Choose the branch your parcels start from first, in E-commerce, Couriers.")
    if courier_for(sender.courier).lists_addresses and not sender.pickup_address:
        # every shop shares the account: without it, the rider may go to another shop
        raise ApplicationError("Choose where the rider collects first, in E-commerce, Couriers.")
    if not CourierBranch.objects.filter(courier=sender.courier, name=data["branch"], is_active=True).exists():
        raise ApplicationError("The courier has no such branch. Pick one from the list.")
    contents = ", ".join(f"{line.quantity.normalize():f} x {line.product_name_snapshot}" for line in order.lines.all())
    shipment = Shipment.objects.create(
        tenant=order.tenant,
        sales_order=order,
        courier=sender.courier,
        reference=_reference(order),
        branch=data["branch"],
        recipient={**{k: data[k] for k in ("name", "phone", "area", "landmark")}, **(pin_of(order) or {})},
        contents=contents[:255],
        weight_kg=data["weight_kg"],
        express=data["express"],
        instruction=data["instruction"],
        cod_amount=cash_to_collect(order),
        booked_by=actor,
    )
    return shipment, sender


def send(*, order, actor, data):
    """Books the parcel. Must not run inside a transaction: the claim has to be
    saved before the courier hears of it."""
    _must_be_live()
    try:
        shipment, sender = _claim(order=order, actor=actor, data=data)
    except IntegrityError:
        raise ApplicationError("This order already has a parcel.") from None
    try:
        booked = courier_for(shipment.courier).book(shipment, sender)
    except CourierRefused as exc:
        return _finish(shipment, state=S.FAILED, problem=str(exc)[:300])
    except CourierUnsure as exc:
        return _finish(shipment, state=S.UNSURE, problem=str(exc)[:300])
    except Exception:  # noqa: BLE001 (our own mistake after the call may have been made: a person must look)
        logger.exception("shipping.book_failed", extra={"shipment_id": shipment.pk})
        return _finish(shipment, state=S.UNSURE, problem="Something went wrong while booking.")
    if Shipment.objects.filter(courier=shipment.courier, courier_order_id=booked.order_id).exists():
        problem = f"They answered with {booked.order_id}, which is another parcel's number."
        return _finish(shipment, state=S.UNSURE, problem=problem)
    return _finish(
        shipment,
        state=S.BOOKED,
        courier_order_id=booked.order_id,
        tracking_url=booked.tracking_url,
        charge=booked.charge,
        courier_status=booked.status,
        problem="",
        next_check_at=timezone.now() + CHECK_EVERY,
    )


def _finish(shipment, **fields):
    for name, value in fields.items():
        setattr(shipment, name, value)
    shipment.save(update_fields=[*fields, "updated_at"])
    logger.info("shipping.parcel", extra={"shipment_id": shipment.pk, "state": shipment.state})
    return shipment


def _locked(shipment, *states):
    shipment = Shipment.objects.select_for_update(of=("self",)).select_related("sales_order", "tenant").get(pk=shipment.pk)
    if shipment.state not in states:
        raise ApplicationError(f"This parcel is {shipment.get_state_display().lower()}.")
    return shipment


@transaction.atomic
def settle_unsure(*, shipment, courier_order_id):
    """Staff looked at the courier's dashboard: it is there under this number, or it isn't there at all."""
    shipment = _locked(shipment, S.UNSURE)
    if not courier_order_id:
        return _finish(shipment, state=S.FAILED, problem="Not found at the courier.")
    if Shipment.objects.filter(courier=shipment.courier, courier_order_id=courier_order_id).exists():
        raise ApplicationError("Another parcel already has that number.")
    return _finish(
        shipment, state=S.BOOKED, courier_order_id=courier_order_id, courier_status="", problem="", next_check_at=timezone.now()
    )


@transaction.atomic
def mark_cancelled(*, shipment):
    """Cancels it with the courier where they let us. With the others, staff did that themselves and say so here."""
    shipment = _locked(shipment, S.BOOKED)
    if courier_for(shipment.courier).cancels:
        _must_be_live()
        _cancel_there(shipment)
    return _finish(shipment, state=S.CANCELLED, next_check_at=None)


def _cancel_there(shipment):
    courier = courier_for(shipment.courier)
    try:
        courier.cancel(shipment.courier_order_id)
    except CourierUnsure as exc:
        raise ApplicationError(f"{exc} It may be cancelled or not: ask where it is, then try again.") from None
    except CourierRefused as exc:
        try:
            words = courier.statuses([shipment.courier_order_id]).get(shipment.courier_order_id)
        except (CourierRefused, CourierUnsure):
            words = None
        if courier.state_of(words) != S.CANCELLED:  # else it was already cancelled there
            raise ApplicationError(f"They did not cancel it: {exc}") from None


@transaction.atomic
def hand_over(*, shipment, actor=None):
    """The rider has the parcel: the stock leaves the shop and the shopper gets the tracking link."""
    shipment = _locked(shipment, S.BOOKED)
    order = shipment.sales_order
    left = [{"sales_order_line": line, "quantity": line.remaining_quantity} for line in order.lines.all() if line.remaining_quantity > 0]
    if left and order.status in SalesOrderStatus.fulfillable_statuses():
        fulfillment = create_sales_fulfillment(
            tenant=shipment.tenant, sales_order=order, fulfilled_by=actor, notes=f"{shipment.get_courier_display()} {shipment.courier_order_id}", lines=left
        )
        post_sales_fulfillment(fulfillment=fulfillment, posted_by=actor)
    _finish(shipment, state=S.MOVING, handed_over_at=timezone.now())
    transaction.on_commit(lambda: _tell_shopper(shipment.pk))
    return shipment


def _tell_shopper(shipment_pk):
    from apps.storefront.emails import send_order_email
    from apps.storefront.models import OnlineOrder

    online = OnlineOrder.objects.select_related("sales_order", "store").filter(sales_order__shipments=shipment_pk).first()
    if online:
        send_order_email(online, "sent")


def apply_status(shipment, words):
    """The courier's latest word on a parcel. Words we don't know are shown, and change nothing."""
    state = courier_for(shipment.courier).state_of(words)
    if state in (S.MOVING, S.DELIVERED, S.RETURNED) and shipment.state == S.BOOKED:
        shipment = hand_over(shipment=shipment)  # the rider took it and nobody pressed the button
    fields = {"courier_status": words, "next_check_at": timezone.now() + CHECK_EVERY}
    if state in (S.DELIVERED, S.RETURNED, S.CANCELLED):
        fields.update(state=state, next_check_at=None)
        if state == S.DELIVERED:
            fields["delivered_at"] = timezone.now()
    return _finish(shipment, **fields)


def check(shipment):
    """Asks the courier about one parcel now. One we are unsure of is looked for by our own reference."""
    if shipment.state == S.UNSURE and courier_for(shipment.courier).finds:
        return _look_for(shipment)
    if shipment.state not in OPEN:
        return shipment
    try:
        found = courier_for(shipment.courier).statuses([shipment.courier_order_id])
    except (CourierRefused, CourierUnsure) as exc:
        raise ApplicationError(str(exc)) from None
    words = found.get(shipment.courier_order_id)
    if not words:
        raise ApplicationError("The courier has no status for it yet.")
    return apply_status(shipment, words)


def _look_for(shipment):
    try:
        found = courier_for(shipment.courier).find(shipment.reference)
    except (CourierRefused, CourierUnsure) as exc:
        raise ApplicationError(str(exc)) from None
    if found is None:  # proves nothing: it may show up there a little later
        raise ApplicationError(f"They have nothing under {shipment.reference} yet. Look on their website before you send it again.")
    shipment = settle_unsure(shipment=shipment, courier_order_id=found.order_id)
    shipment = _finish(shipment, charge=found.charge)
    return apply_status(shipment, found.status) if found.status else shipment


def poll(now=None):
    """The worker's round: a few parcels at a time, so a slow courier never holds up the other jobs."""
    now = now or timezone.now()
    Shipment.objects.filter(state=S.BOOKING, created_at__lt=now - STUCK_AFTER).update(
        state=S.UNSURE, problem="The server stopped while booking.", updated_at=now
    )
    done = 0
    for code, courier in COURIERS.items():
        if not courier.configured():
            continue
        due = Shipment.objects.filter(courier=code, state__in=OPEN, next_check_at__lte=now)
        due.filter(created_at__lt=now - STOP_CHECKING_AFTER).update(next_check_at=None)
        rows = list(due.exclude(courier_order_id="").order_by("next_check_at")[:CHECKS_PER_ROUND])
        if not rows:
            continue
        # Moved on first: one broken parcel, or a second worker, never repeats the round.
        Shipment.objects.filter(pk__in=[r.pk for r in rows]).update(next_check_at=now + CHECK_EVERY)
        for row in rows:
            try:
                words = courier.statuses([row.courier_order_id]).get(row.courier_order_id)
                if words:
                    apply_status(row, words)
                    done += 1
            except CourierUnsure as exc:
                logger.warning("shipping.poll_failed", extra={"courier": code, "reason": str(exc)})
                due.update(next_check_at=now + timedelta(minutes=5))  # they are down: leave them be
                break
            except (CourierRefused, ApplicationError) as exc:
                logger.warning("shipping.poll_refused", extra={"shipment_id": row.pk, "reason": str(exc)})
            except Exception:  # noqa: BLE001
                logger.exception("shipping.poll_error", extra={"shipment_id": row.pk})
    return done


def refuse_cancel_if_sent(order):
    if order.shipments.filter(~Q(state=S.DELIVERED), state__in=S.active()).exists():
        raise ApplicationError("A courier has this order. Cancel the parcel first.")
