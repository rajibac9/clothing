"""
A website order, from "place" to accepted, declined or expired.

Placing one creates an ordinary confirmed `SalesOrder`, which reserves its
stock, plus an `OnlineOrder` beside it. The email is proven, the phone is
not, so the stock is only held for a while: staff call and accept, or the
hold ends and everything goes back on sale.
"""

import hashlib
import json
import logging
from datetime import timedelta
from decimal import Decimal

from django.conf import settings
from django.db import transaction
from django.db.models import Q
from django.utils import timezone
from rest_framework import status

from common.exceptions.exceptions import ApplicationError

from apps.customers.models import Customer, CustomerStatus, CustomerType
from apps.customers.services import create_customer
from apps.sales.models import OrderSource, SalesOrderStatus
from apps.sales.services import cancel_sales_order, confirm_sales_order, create_sales_order
from apps.settings.models import Store

from ..emails import send_new_order_to_shop, send_order_email
from ..exceptions import StorefrontError
from ..meta import money
from ..models import OnlineOrder
from . import online_pay
from .quote import find_variants, quote

logger = logging.getLogger("erpfornepal.storefront")

MAX_WAITING = 3


def _conflict(message, code):
    return StorefrontError(message, code=code, status_code=status.HTTP_409_CONFLICT)


def _fingerprint(data, email):
    """The same order sent again has the same fingerprint; the proof may differ."""
    body = {k: v for k, v in data.items() if k not in ("email_proof", "idempotency_key")}
    return hashlib.sha256(json.dumps([email, body], sort_keys=True, default=str).encode()).hexdigest()


def _customer_for(tenant, *, email, name, phone):
    """The person who proved this email. Their record is reused as it is: a web
    form must not rewrite what staff keep on file."""
    known = Customer.objects.filter(tenant=tenant, email__iexact=email).exclude(status=CustomerStatus.ARCHIVED).order_by("id").first()
    if known:
        return known
    first, _, last = name.partition(" ")
    return create_customer(
        tenant=tenant, customer_type=CustomerType.INDIVIDUAL, first_name=first[:100], last_name=last[:100], email=email, mobile_phone=phone
    )


def address_snapshot(address, *, name, phone):
    """Nepal's address in the ERP's own keys, so every screen and invoice shows
    it, with the exact parts beside them for a courier."""
    ward = f"Ward {address['ward']}" if address.get("ward") else ""
    return {
        "recipient_name": name,
        "address_line_1": ", ".join(dict.fromkeys(filter(None, [address["tole"], address["area"], ward]))),
        "address_line_2": f"Near {address['landmark']}" if address["landmark"] else "",
        "city": address["municipality"],
        "state_province": address["province"],
        "postal_code": "",
        "country": "NP",
        "phone": phone,
        **{k: address.get(k) for k in ("province", "district", "municipality", "area", "branch", "ward", "tole", "landmark")},
        **{k: str(address[k]) for k in ("latitude", "longitude") if address.get(k) is not None},
    }


def _refuse_if_too_many_waiting(store, *, email, phone):
    waiting = OnlineOrder.objects.filter(
        Q(email=email) | Q(phone=phone),
        store=store,
        accepted_at__isnull=True,
        expired_at__isnull=True,
        sales_order__status=SalesOrderStatus.CONFIRMED,
    )
    if waiting.count() >= MAX_WAITING:
        raise StorefrontError(
            "You already have orders waiting for our call. We will ring you soon.", code="too_many_waiting", status_code=429
        )


@transaction.atomic
def place_order(shop, *, email, data):
    """Returns (order, created). Sending the same order twice returns the first one."""
    store = shop.store
    # One order at a time per shop: two shoppers can't take the last piece, and
    # a double tap can't become two orders.
    Store.objects.select_for_update().get(pk=store.pk)

    fingerprint = _fingerprint(data, email)
    before = OnlineOrder.objects.select_related("sales_order", "store").filter(store=store, idempotency_key=data["idempotency_key"]).first()
    if before:
        if before.request_hash != fingerprint:
            raise _conflict("This order was already sent with different details. Please start again.", "key_reused")
        return before, False

    _refuse_if_too_many_waiting(store, email=email, phone=data["phone"])

    offer = quote(shop, lines=data["lines"], branch=data["address"]["branch"])
    if not offer["canOrder"]:
        raise _conflict("Something in your bag changed. Please look at it again.", offer["problem"])
    way = next((m for m in offer["paymentMethods"] if m["code"] == data["payment_method"] and m["available"]), None)
    if way is None:
        raise StorefrontError("That way to pay isn't available here.", code="payment_unavailable")
    pay_now = Decimal(way["payNow"])
    if pay_now != data["expected_pay_now"]:
        raise _conflict("How this shop is paid just changed. Please look at it again.", "pay_now_changed")
    if Decimal(offer["total"]) != data["expected_total"]:
        raise _conflict(f"The total is now NPR {offer['total']}. Please check it before you order.", "total_changed")

    zone = offer["delivery"]
    wanted = {row["variantId"]: row["quantity"] for row in offer["lines"]}
    variants = sorted(find_variants(shop, wanted).values(), key=lambda v: v.pk)
    try:
        order = create_sales_order(
            tenant=shop.tenant,
            warehouse=shop.warehouse,
            branch=shop.warehouse.branch,
            customer=_customer_for(shop.tenant, email=email, name=data["name"], phone=data["phone"]),
            currency=shop.tenant.currency,
            shipping_amount=Decimal(zone["fee"]),
            notes=data.get("note", ""),
            source=OrderSource.WEBSITE,
            lines=[{"product": v.product, "variant": v, "quantity": Decimal(wanted[str(v.public_id)])} for v in variants],
        )
        # This order goes to whom and where the shopper just typed.
        address = address_snapshot(data["address"], name=data["name"], phone=data["phone"])
        order.customer_name_snapshot = data["name"]
        order.customer_email_snapshot = email
        order.customer_phone_snapshot = data["phone"]
        order.shipping_address_snapshot = order.billing_address_snapshot = address
        order.save()
        order = confirm_sales_order(sales_order=order)
    except StorefrontError:
        raise
    except ApplicationError as exc:
        # A suspended customer, or stock staff just moved: the reason is for the log.
        logger.warning("storefront.order_refused", extra={"store_id": store.pk, "reason": str(exc.detail)})
        raise _conflict("We could not place this order. Please order on WhatsApp.", "refused")

    online = OnlineOrder.objects.create(
        tenant=shop.tenant,
        store=store,
        sales_order=order,
        idempotency_key=data["idempotency_key"],
        request_hash=fingerprint,
        payment_method=data["payment_method"],
        email=email,
        phone=data["phone"],
        zone_code=zone["code"],
        zone_label=zone["label"],
        zone_eta=zone["eta"],
        vat_included=offer["vatIncluded"],
        pay_now=pay_now,
        hold_expires_at=timezone.now() + (online_pay.FIRST_HOLD if pay_now else timedelta(hours=settings.STOREFRONT_COD_HOLD_HOURS)),
    )
    if not pay_now:  # else both are told once it is paid
        transaction.on_commit(lambda: (send_order_email(online, "received"), send_new_order_to_shop(online)))
    logger.info("storefront.order_placed", extra={"online_order_id": online.pk, "store_id": store.pk})
    return online, True


def _locked(online):
    return OnlineOrder.objects.select_for_update(of=("self",)).select_related("sales_order", "store").get(pk=online.pk)


@transaction.atomic
def accept_order(*, online, actor):
    """Staff spoke to the shopper: the stock is theirs and the clock stops."""
    online = _locked(online)
    if online.stage == "unpaid":
        raise ApplicationError("The shopper has not paid yet. If they paid another way, record it on the sales order first.")
    if online.stage != "received":
        raise ApplicationError(f"This order is already {online.stage}.")
    if online.sales_order.status != SalesOrderStatus.CONFIRMED:
        raise ApplicationError("This order can no longer be accepted.")
    online.accepted_at = timezone.now()
    online.accepted_by = actor
    online.save(update_fields=["accepted_at", "accepted_by", "updated_at"])
    transaction.on_commit(lambda: send_order_email(online, "accepted"))
    return online


@transaction.atomic
def decline_order(*, online, actor):
    """Staff could not confirm it, or the shopper changed their mind."""
    online = _locked(online)
    online.sales_order = cancel_sales_order(sales_order=online.sales_order, cancelled_by=actor)
    if online.stage != "unpaid" and (online.paid_now_at or not online.pay_now):  # else they never heard from us at all
        transaction.on_commit(lambda: send_order_email(online, "cancelled"))
    return online


@transaction.atomic
def _expire(pk, now):
    online = OnlineOrder.objects.select_for_update(of=("self",)).select_related("sales_order", "store").get(pk=pk)
    if online.stage not in ("received", "unpaid") or online.hold_expires_at > now or online.sales_order.status != SalesOrderStatus.CONFIRMED:
        return False
    if online.amount_kept:  # somebody's money is in it: only a person may cancel it
        return False
    online.sales_order = cancel_sales_order(sales_order=online.sales_order)
    online.expired_at = now
    online.save(update_fields=["expired_at", "updated_at"])
    if not online.pay_now:
        transaction.on_commit(lambda: send_order_email(online, "expired"))
    return True


def expire_holds(now=None):
    """Puts the stock of orders nobody accepted back on sale. One bad order
    never stops the rest. Safe to run as often as you like."""
    now = now or timezone.now()
    due = (
        OnlineOrder.objects.filter(
            hold_expires_at__lte=now, accepted_at__isnull=True, expired_at__isnull=True, paid_now_at__isnull=True, sales_order__status=SalesOrderStatus.CONFIRMED
        )
        .select_related("sales_order__payment")
        .order_by("pk")
    )
    done = 0
    for online in list(due):
        pk = online.pk
        try:
            if online.pay_now and online_pay.note_payment(online):
                continue  # staff recorded the payment themselves
            if online.pay_now and not online_pay.last_look(online, now):
                continue
            done += _expire(pk, now)
        except Exception:  # noqa: BLE001
            logger.exception("storefront.expire_failed", extra={"online_order_id": pk})
    return done


def _tracking(online):
    parcel = online.parcel
    if parcel is None or parcel.handed_over_at is None:
        return None
    return {"courier": parcel.get_courier_display(), "url": parcel.tracking_url or None, "state": parcel.state}


def describe(online):
    """The order for the shopper's own tracking page: no phone, no address."""
    order = online.sales_order
    return {
        "id": str(online.public_id),
        "number": order.order_number,
        "stage": online.stage,
        "placedAt": online.created_at.isoformat(),
        "confirmBy": online.hold_expires_at.isoformat() if online.stage == "received" and not online.amount_kept else None,
        "holdUntil": online.hold_expires_at.isoformat() if online.stage == "unpaid" else None,
        "currency": order.currency,
        "lines": [
            {
                "name": line.product_name_snapshot,
                "sku": line.sku_snapshot,
                "quantity": int(line.quantity),
                "price": money(line.unit_price),
                "total": money(line.line_total),
            }
            for line in order.lines.all()
        ],
        "subtotal": money(order.subtotal),
        "delivery": {"label": online.zone_label, "fee": money(order.shipping_amount), "eta": online.zone_eta},
        "vatIncluded": money(online.vat_included),
        "total": money(order.total_amount),
        "paymentMethod": online.payment_method,
        "paid": online.paid,
        "payNow": money(online.left_to_pay_now) if online.stage == "unpaid" else None,
        "paidSoFar": money(online.amount_kept),
        "leftToPay": money(max(order.total_amount - online.amount_kept, 0)),
        "tracking": _tracking(online),
    }
