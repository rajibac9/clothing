"""
The cash riders collect, from the courier's statement to the shop.

    delivered -> waiting for the courier -> on a statement -> paid out to the shop

The courier's account is the platform's, so a statement is entered by a platform
admin and may name parcels of any shop. Entering it records a payment on each
order, and the courier's fees and losses as expenses of the shop. What a shop is
owed is then simply its statement lines no payout has covered yet.
"""

import logging
from collections import defaultdict
from decimal import Decimal

from django.db import IntegrityError, transaction
from django.db.models import Count, F, Min, Q, Sum
from django.utils import timezone

from common.exceptions.exceptions import ApplicationError

from apps.expenses.models import ExpenseCategory
from apps.expenses.services import approve_expense, create_expense, create_expense_category, pay_expense, submit_expense
from apps.payments.models import PaymentMethod
from apps.payments.services import get_or_create_payment, process_payment

from ..models import CourierStatement, Shipment, ShipmentState, Shortfall, ShopPayout, StatementLine
from . import parcels

logger = logging.getLogger("erpfornepal.shipping")

S = ShipmentState
ZERO = Decimal("0.00")
METHOD = "COURIER"  # apps.accounting knows it by this code
CASH_LEFT = Q(state=S.DELIVERED, cod_settled__lt=F("cod_amount"))
WAITING = CASH_LEFT | Q(state__in=[S.DELIVERED, S.RETURNED], fee_settled__isnull=True)
ON_THE_WAY = Q(state__in=[S.BOOKED, S.MOVING])


def cash_left(shipment):
    """What the courier should still pay for this parcel. Nothing is collected for a returned one."""
    return ZERO if shipment.state == S.RETURNED else shipment.cod_amount - shipment.cod_settled


def parcels_of(courier, *, on_the_way=False):
    """What a statement of this courier could name, in every shop. The oldest first: it is the most overdue."""
    wanted = WAITING | ON_THE_WAY if on_the_way else WAITING
    return Shipment.objects.filter(wanted, courier=courier).select_related("sales_order", "tenant").order_by("delivered_at", "pk")


def _method():
    return PaymentMethod.objects.get_or_create(
        tenant=None, code=METHOD, defaults={"name": "Cash via courier", "is_system": True, "description": "Recorded by a courier's statement."}
    )[0]


def _arrived(shipment, actor):
    """They paid for it, so it was delivered, whatever their status said."""
    if shipment.state == S.BOOKED:
        shipment = parcels.hand_over(shipment=shipment, actor=actor)
    shipment.state = S.DELIVERED
    shipment.delivered_at = timezone.now()
    shipment.next_check_at = None
    return shipment


def _settle(statement, shipment, *, received, fee, shortfall, actor):
    name = shipment.courier_order_id or shipment.reference
    if shipment.state in (S.BOOKED, S.MOVING):
        if received <= 0:
            raise ApplicationError(f"{name} is not delivered yet, so it can't be on a statement without its cash.")
        shipment = _arrived(shipment, actor)
    elif shipment.state not in (S.DELIVERED, S.RETURNED):
        raise ApplicationError(f"{name} is {shipment.get_state_display().lower()}.")

    due = cash_left(shipment)
    if received > due:
        raise ApplicationError(f"{name}: they owe NPR {due}, not NPR {received}.")
    short = due - received
    if short and not shortfall:
        raise ApplicationError(f"{name} is NPR {short} short. Say what happened to it.")
    lost = short if shortfall == Shortfall.LOST else ZERO

    line = StatementLine(
        tenant=shipment.tenant, statement=statement, shipment=shipment, received=received, fee=fee, short=short, shortfall=shortfall if short else ""
    )
    # The shopper paid the rider, so a sum the courier lost is still paid by the shopper.
    credit = received + lost
    payment = get_or_create_payment(tenant=shipment.tenant, sales_order=shipment.sales_order, created_by=actor) if credit else None
    if payment:
        takes = min(credit, payment.remaining_amount.quantize(parcels.CENT))
        line.paid_twice = credit - takes
        credit = takes
    line.save()
    if credit > 0:
        process_payment(
            payment=payment, payment_method=_method(), amount=credit, created_by=actor,
            idempotency_key=f"courier-line-{line.pk}", internal_reference=f"{shipment.reference} on {statement.reference}"[:255],
        )  # fmt: skip

    shipment.cod_settled += due if short and shortfall != Shortfall.OWED else received
    shipment.fee_settled = (shipment.fee_settled or ZERO) + fee
    shipment.save(update_fields=["state", "delivered_at", "next_check_at", "cod_settled", "fee_settled", "updated_at"])
    return line, lost


def _expense(*, order, statement, name, code, amount, actor):
    """An expense already paid: the courier kept it back from the cash."""
    tenant = order.tenant
    category = ExpenseCategory.objects.filter(tenant=tenant, code__iexact=code).first() or create_expense_category(tenant=tenant, name=name, code=code)
    expense = create_expense(
        tenant=tenant, business=order.warehouse.business, category=category, expense_date=statement.paid_on, subtotal=amount,
        currency=order.currency, payment_method=_method(), description=f"{name}, {statement}", reference_number=statement.reference[:50],
        created_by=actor, idempotency_key=f"courier-{code.lower()}-{statement.pk}",
    )  # fmt: skip
    submit_expense(expense=expense, actor=actor)
    approve_expense(expense=expense, actor=actor, tenant=tenant)
    pay_expense(expense=expense, actor=actor)


@transaction.atomic
def enter_statement(*, courier, reference, paid_on, note="", lines, actor):
    """`lines`: [{shipment (public id), received, fee, shortfall}]. All of it is recorded, or none."""
    reference = " ".join(reference.split())
    try:
        with transaction.atomic():
            statement = CourierStatement.objects.create(courier=courier, reference=reference, paid_on=paid_on, note=note, created_by=actor)
    except IntegrityError:
        raise ApplicationError(f"Statement {reference} was already entered.") from None

    wanted = {line["shipment"]: line for line in lines}
    # Locked in one order, so two people entering statements can't block each other.
    rows = list(
        Shipment.objects.select_for_update(of=("self",))
        .filter(public_id__in=wanted, courier=courier)
        .select_related("sales_order__warehouse__business", "sales_order__tenant", "tenant")
        .order_by("pk")
    )
    if len(rows) != len(wanted):
        raise ApplicationError(f"{len(wanted) - len(rows)} of these parcels were not sent with {statement.get_courier_display()}.")

    order_of, fees, losses = {}, defaultdict(Decimal), defaultdict(Decimal)
    for shipment in rows:
        data = wanted[shipment.public_id]
        line, lost = _settle(statement, shipment, received=data["received"], fee=data["fee"], shortfall=data["shortfall"], actor=actor)
        order_of[shipment.tenant_id] = shipment.sales_order
        fees[shipment.tenant_id] += line.fee
        losses[shipment.tenant_id] += lost
        statement.received += line.received
        statement.fees += line.fee
    for tenant_id, order in order_of.items():
        for name, code, amount in (("Courier delivery fees", "COURIER", fees[tenant_id]), ("Cash lost by the courier", "COURIER-LOSS", losses[tenant_id])):
            if amount > 0:
                _expense(order=order, statement=statement, name=name, code=code, amount=amount, actor=actor)
    statement.save(update_fields=["received", "fees"])
    logger.info("shipping.statement_entered", extra={"statement_id": statement.pk, "parcels": len(rows)})
    return statement


def shops_to_pay():
    """[{tenant, received, fees, parcels, since}] for every shop whose cash the platform holds."""
    return (
        StatementLine.objects.filter(payout__isnull=True)
        .values("tenant__public_id", "tenant__name")
        .annotate(received=Sum("received"), fees=Sum("fee"), parcels=Count("pk"), since=Min("statement__paid_on"))
        .order_by("tenant__name")
    )


@transaction.atomic
def pay_shop(*, tenant, amount, paid_on, reference, actor):
    """`amount` is what the admin saw and transferred. If a statement came in since, it no longer fits and nothing is recorded."""
    lines = list(StatementLine.objects.select_for_update().filter(tenant=tenant, payout__isnull=True).order_by("pk"))
    owed = sum((line.received - line.fee for line in lines), ZERO)
    if owed <= 0:
        raise ApplicationError("This shop is owed nothing right now.")
    if owed != amount:
        raise ApplicationError(f"This shop is now owed NPR {owed}. Look again before you pay.")
    payout = ShopPayout.objects.create(tenant=tenant, amount=owed, paid_on=paid_on, reference=reference, created_by=actor)
    StatementLine.objects.filter(pk__in=[line.pk for line in lines]).update(payout=payout)
    logger.info("shipping.shop_paid", extra={"payout_id": payout.pk, "tenant_id": tenant.pk})
    return payout


def shop_summary(tenant):
    """Where a shop's courier money is now, in three sums."""
    mine = Shipment.objects.filter(tenant=tenant)
    way = mine.filter(state=S.MOVING).aggregate(cash=Sum("cod_amount"), n=Count("pk"))
    due = mine.filter(CASH_LEFT).aggregate(cash=Sum(F("cod_amount") - F("cod_settled")), n=Count("pk"), since=Min("delivered_at"))
    held = StatementLine.objects.filter(tenant=tenant, payout__isnull=True).aggregate(got=Sum("received"), fees=Sum("fee"), n=Count("pk"))
    return {
        "on_the_way": {"amount": way["cash"] or ZERO, "parcels": way["n"]},
        "with_courier": {"amount": due["cash"] or ZERO, "parcels": due["n"], "since": due["since"]},
        "to_be_paid_out": {"amount": (held["got"] or ZERO) - (held["fees"] or ZERO), "parcels": held["n"]},
    }
