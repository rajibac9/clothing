"""Emails to shoppers and to the shop. Plain text; a failure is logged, never raised."""

import logging

from django.conf import settings
from django.core.mail import EmailMessage

from apps.settings.models import BusinessSettings

from .meta import money
from .models import OnlinePaymentMethod

logger = logging.getLogger("erpfornepal.storefront")


def _shop_identity(store):
    details = BusinessSettings.objects.filter(business=store.business).first()
    name = (details and details.display_name) or store.business.tenant.name
    reply_to = (details and details.support_email) or store.business.tenant.email
    return " ".join(name.split()), reply_to  # one line: it goes into the subject


def _send(*, to, subject, body, reply_to=""):
    try:
        EmailMessage(subject, body, settings.DEFAULT_FROM_EMAIL, [to], reply_to=[reply_to] if reply_to else None).send()
        return True
    except Exception:  # noqa: BLE001 (whatever the mail server does, the caller decides what it means)
        logger.exception("storefront.email_failed", extra={"subject": subject})
        return False


def send_code_email(*, store, email, code, minutes):
    name, reply_to = _shop_identity(store)
    return _send(
        to=email,
        reply_to=reply_to,
        subject=f"{code} is your {name} code",
        body=(
            f"Your code to order from {name} is {code}\n\n"
            f"It works for {minutes} minutes. If you didn't ask for it, ignore this email: nothing was ordered.\n"
        ),
    )


def _order_text(online):
    order = online.sales_order
    lines = "\n".join(f"  {line.quantity.normalize():f} x {line.product_name_snapshot} ({line.sku_snapshot})" for line in order.lines.all())
    kept, left = online.amount_kept, order.total_amount - online.amount_kept
    paid = "" if not kept else f"Paid: NPR {money(kept)}\n" + (f"Still to pay: NPR {money(left)}\n" if left > 0 else "")
    return (
        f"{lines}\n\n"
        f"Delivery to {online.zone_label}: NPR {money(order.shipping_amount)}\n"
        f"Total: NPR {money(order.total_amount)}, {online.get_payment_method_display().lower()}\n{paid}"
    )


SHOPPER = {
    "received": ("We have your order {number}", "Thank you.{arrived} We will call {phone} to confirm it{how_to_pay} before we send it.\n"),
    "accepted": ("Your order {number} is confirmed", "Your order is confirmed and we are getting it ready. {when_paid}{eta}\n"),
    "sent": ("Your order {number} is on its way", "{courier} has your parcel. {eta}\n{pay}{track}"),
    "cancelled": ("Your order {number} was cancelled", "Your order was cancelled. {charged}\n"),
    "expired": (
        "Your order {number} was not confirmed",
        "We could not confirm your order in time, so it was cancelled. {charged} You are welcome to order again.\n",
    ),
}


def send_order_email(online, event):
    """Tells the shopper what happened to their order."""
    if online.store is None:
        return False
    name, reply_to = _shop_identity(online.store)
    subject, intro = SHOPPER[event]
    parcel = online.parcel
    owes = online.payment_method == OnlinePaymentMethod.ADVANCE and not online.paid
    facts = {
        "arrived": f" Your payment of NPR {money(online.amount_kept)} has arrived." if online.amount_kept else "",
        "how_to_pay": " and tell you how to pay" if owes else "",
        "when_paid": "We send it as soon as your payment has arrived. " if owes else "",
        "charged": "The shop returns what you paid." if online.amount_kept else "You have not been charged.",
        "number": online.sales_order.order_number,
        "phone": online.phone,
        "eta": f"Delivery takes {online.zone_eta}." if online.zone_eta else "",
        "courier": parcel.get_courier_display() if parcel else "The courier",
        "pay": f"Please keep NPR {money(parcel.cod_amount)} ready for the rider.\n" if parcel and parcel.cod_amount else "",
        "track": f"Where it is now: {parcel.tracking_url}\n" if parcel and parcel.tracking_url else "",
    }
    return _send(
        to=online.email,
        reply_to=reply_to,
        subject=f"{name}: {subject.format(**facts)}",
        body=f"{intro.format(**facts)}\n{_order_text(online)}\nFollow it here: https://{online.store.domain}/order/{online.public_id}\n",
    )


def send_new_order_to_shop(online):
    """Staff must call the shopper before the hold ends, so they hear at once."""
    name, to = _shop_identity(online.store)
    if not to:
        return False
    order = online.sales_order
    pays = " and say how to pay" if online.payment_method == OnlinePaymentMethod.ADVANCE else ""
    waits = (
        f"They have paid NPR {money(online.amount_kept)}, so it stays open until you accept or cancel it."
        if online.amount_kept
        else f"If nobody accepts it within {settings.STOREFRONT_COD_HOLD_HOURS} hours, it is cancelled and the stock goes back on sale."
    )
    return _send(
        to=to,
        subject=f"New website order {order.order_number}: call {online.phone}",
        body=(
            f"{order.customer_name_snapshot} ordered from the {name} website.\n"
            f"Call {online.phone} to confirm{pays}, then accept the order in the admin app.\n"
            f"{waits}\n\n"
            f"{_order_text(online)}"
        ),
    )


def send_late_payment_to_shop(online, amount):
    """Money came in for an order that was cancelled, or was paid already."""
    name, to = _shop_identity(online.store) if online.store else ("", "")
    if not to:
        return False
    number = online.sales_order.order_number
    return _send(
        to=to,
        subject=f"Send money back: website order {number}",
        body=(
            f"{online.sales_order.customer_name_snapshot} paid NPR {money(amount)} by QR for order {number} on the {name} website, "
            f"but the order was already cancelled or paid.\n"
            f"Call {online.phone}: send the money back, or make a new order for them. Record the refund in the admin app.\n"
        ),
    )
