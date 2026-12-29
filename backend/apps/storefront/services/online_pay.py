"""
Paying a website order with a QR code, all of it or only its delivery fee.

Order placed ("unpaid", stock held a few minutes) -> a QR code -> the shopper's
bank app -> we ask Fonepay -> the payment is on the sales order and staff see it.

- Nothing the browser says counts: only Fonepay's answer to our own server.
- A code that ran out leaves the order; the same order gets a new code.
- An order with money in it is never cancelled by the clock.
- Money that arrives after the order was cancelled is still recorded, and staff
  are told to send it back.
"""

import logging
import uuid
from datetime import timedelta

from django.conf import settings
from django.db import transaction
from django.db.models import Q
from django.utils import timezone
from reportlab.graphics.barcode import qrencoder

from apps.payments.models import PaymentMethod, PaymentMethodType
from apps.payments.providers import fonepay
from apps.payments.services import get_or_create_payment, process_payment
from apps.sales.models import SalesOrderStatus

from ..emails import send_late_payment_to_shop, send_new_order_to_shop, send_order_email
from ..exceptions import StorefrontError
from ..meta import money
from ..models import OnlineOrder, QrPayment, QrState

logger = logging.getLogger("erpfornepal.storefront")

CODE_LASTS = timedelta(minutes=5)
FIRST_HOLD = timedelta(minutes=15)
LONGEST_HOLD = timedelta(minutes=45)
MAX_CODES = 8
ASK_EVERY = timedelta(seconds=4)
ASK_LATER_EVERY = timedelta(minutes=2)
STOP_ASKING_AFTER = timedelta(hours=1)
ROUND = 10
METHOD = "FONEPAY"


def ready(shop):
    """The shop has a merchant account and its owner wants shoppers to use it."""
    return shop.pays_online and fonepay.account_of(shop.tenant) is not None


def _method():
    return PaymentMethod.objects.get_or_create(
        tenant=None, code=METHOD,
        defaults={"name": "Fonepay QR", "method_type": PaymentMethodType.DIGITAL_WALLET, "is_system": True, "requires_provider": False},
    )[0]  # fmt: skip


def draw(text):
    """The code as one SVG path on a square of `size`, a quiet edge included."""
    code = qrencoder.QRCode(None, qrencoder.QRErrorCorrectLevel.M)
    code.addData(text)
    code.make()
    n, edge, path = code.moduleCount, 4, []
    for y in range(n):
        x = 0
        while x < n:
            start = x
            while x < n and code.isDark(y, x):
                x += 1
            if x > start:
                path.append(f"M{start + edge} {y + edge}h{x - start}v1h-{x - start}z")
            x += 1
    return {"size": n + 2 * edge, "path": "".join(path)}


def describe_code(qr):
    return {"amount": money(qr.amount), "expiresAt": qr.expires_at.isoformat(), **draw(qr.text)}


def _refuse(message, code, status=409):
    return StorefrontError(message, code=code, status_code=status)


def _closed(online):
    return _refuse("This order is no longer waiting for a payment.", "not_waiting") if online.stage != "unpaid" else None


def start(online):
    """A code to pay with now: the one already shown while it lasts, else a new one."""
    now = timezone.now()
    problem = _closed(online)
    if problem:
        raise problem
    showing = online.qr_payments.filter(state=QrState.WAITING, expires_at__gt=now + timedelta(minutes=1)).order_by("-pk").first()
    if showing:
        return showing
    if online.qr_payments.count() >= MAX_CODES or now + CODE_LASTS > online.created_at + LONGEST_HOLD:
        raise _refuse("Too much time has passed. Please order again.", "too_late")
    account = fonepay.account_of(online.tenant)
    if account is None:
        raise _refuse("Paying by QR is not available right now.", "pay_unavailable", 503)
    prn = uuid.uuid4().hex[:24]
    order = online.sales_order
    try:  # asked outside a transaction: Fonepay may be slow
        text = fonepay.make_qr(account, prn=prn, amount=online.left_to_pay_now, remarks1=order.order_number[:25], remarks2="Website order")
    except fonepay.FonepayError as exc:
        logger.error("storefront.qr_failed", extra={"online_order_id": online.pk, "reason": str(exc)})
        raise _refuse("The QR code could not be made. Please try again in a minute.", "pay_unavailable", 503) from None
    with transaction.atomic():
        locked = OnlineOrder.objects.select_for_update().get(pk=online.pk)
        problem = _closed(locked)
        if problem:
            raise problem
        qr = QrPayment.objects.create(
            tenant=online.tenant, online=online, prn=prn, amount=online.left_to_pay_now, text=text, expires_at=now + CODE_LASTS, next_check_at=now + ASK_EVERY
        )
        # The pieces stay theirs for as long as the code on their screen works.
        locked.hold_expires_at = max(locked.hold_expires_at, qr.expires_at + timedelta(minutes=2))
        locked.save(update_fields=["hold_expires_at", "updated_at"])
    return qr


@transaction.atomic
def _settle(qr, trace):
    qr = QrPayment.objects.select_for_update().get(pk=qr.pk)
    if qr.state == QrState.PAID:
        return False
    online = OnlineOrder.objects.select_for_update(of=("self",)).select_related("sales_order", "store", "tenant").get(pk=qr.online_id)
    payment = get_or_create_payment(tenant=online.tenant, sales_order=online.sales_order)
    takes = min(qr.amount, payment.remaining_amount)
    if takes > 0:
        process_payment(payment=payment, payment_method=_method(), amount=takes, idempotency_key=f"qr-{qr.prn}", internal_reference=f"Fonepay {trace}")
    qr.state, qr.trace, qr.paid_twice, qr.next_check_at = QrState.PAID, trace, qr.amount - max(takes, 0), None
    qr.save(update_fields=["state", "trace", "paid_twice", "next_check_at", "updated_at"])
    logger.info("storefront.qr_paid", extra={"online_order_id": online.pk, "qr_id": qr.pk})
    note_payment(online)
    if qr.paid_twice or online.stage in ("cancelled", "expired"):
        transaction.on_commit(lambda: send_late_payment_to_shop(online, qr.amount))
    return True


def note_payment(online):
    """What was to be paid first has arrived, by QR or recorded by staff: from here it is an order like any other."""
    if online.paid_now_at or online.sales_order.status != SalesOrderStatus.CONFIRMED:
        return False
    online.sales_order.refresh_from_db()  # its payment was just made
    if online.left_to_pay_now > 0:
        return False
    online.paid_now_at = timezone.now()
    online.hold_expires_at = online.paid_now_at + timedelta(hours=settings.STOREFRONT_COD_HOLD_HOURS)
    online.save(update_fields=["paid_now_at", "hold_expires_at", "updated_at"])
    transaction.on_commit(lambda: (send_order_email(online, "received"), send_new_order_to_shop(online)))
    return True


def ask(qr):
    """Asks Fonepay about one code. True when it is paid. Raises FonepayError without an answer."""
    account = fonepay.account_of(qr.tenant)
    if account is None:
        raise fonepay.FonepayError("This shop has no Fonepay account on this server.")
    trace = fonepay.is_paid(account, prn=qr.prn)
    if trace:
        _settle(qr, trace)
    return bool(trace)


def _claim(now, **which):
    """One asker at a time for each code, however many tabs and workers are looking."""
    due = QrPayment.objects.filter(state=QrState.WAITING, next_check_at__lte=now, **which).select_related("tenant").order_by("next_check_at")
    for qr in due[:ROUND]:
        later = now + (ASK_EVERY if now < qr.expires_at + timedelta(minutes=1) else ASK_LATER_EVERY)
        if QrPayment.objects.filter(pk=qr.pk, next_check_at=qr.next_check_at).update(next_check_at=later, updated_at=now):
            yield qr


def check(online):
    """The shopper's page asks "did it arrive?" every few seconds."""
    for qr in _claim(timezone.now(), online=online):
        try:
            ask(qr)
        except fonepay.FonepayError as exc:
            logger.warning("storefront.qr_check_failed", extra={"qr_id": qr.pk, "reason": str(exc)})


def poll(now=None):
    """The worker's round, for shoppers who closed the page after paying."""
    now = now or timezone.now()
    QrPayment.objects.filter(state=QrState.WAITING, expires_at__lt=now - STOP_ASKING_AFTER).update(state=QrState.CLOSED, next_check_at=None, updated_at=now)
    done = 0
    for qr in _claim(now):
        try:
            done += ask(qr)
        except fonepay.FonepayError as exc:
            logger.warning("storefront.qr_check_failed", extra={"qr_id": qr.pk, "reason": str(exc)})
        except Exception:  # noqa: BLE001 (one broken payment never stops the others)
            logger.exception("storefront.qr_check_error", extra={"qr_id": qr.pk})
    return done


def last_look(online, now):
    """Before the clock cancels an unpaid order. False when it must wait: they
    paid, or Fonepay can't be asked and there is still a little patience left."""
    for qr in online.qr_payments.filter(state=QrState.WAITING).select_related("tenant"):
        try:
            if ask(qr):
                return False
        except fonepay.FonepayError:
            if now < online.hold_expires_at + timedelta(minutes=10):
                return False
    return True


UNPAID = Q(pay_now__gt=0, paid_now_at__isnull=True)
