"""
An order somebody made in a chat or on the phone, typed in by staff while they
are still talking. It becomes an ordinary confirmed sales order, with its stock
reserved and an address a courier can use, so everything after it (parcel, cash,
returns) is the same as for a website order.
"""

import logging
from datetime import timedelta
from decimal import Decimal
from types import SimpleNamespace

from django.db import IntegrityError, transaction
from django.db.models import Count, F, Func, Q, Value
from django.db.models.functions import Right
from django.utils import timezone

from common.exceptions.exceptions import ApplicationError

from apps.customers.models import Customer, CustomerStatus, CustomerType
from apps.customers.services import create_customer
from apps.payments.models import PaymentMethod
from apps.payments.services import get_or_create_payment, process_payment
from apps.sales.models import OrderSource, SalesOrder, SalesOrderStatus
from apps.sales.services import confirm_sales_order, create_sales_order
from apps.settings.resolvers import resolve_business
from apps.shipping.models import ShipmentState
from apps.shipping.services import places
from apps.shipping.services.cash import METHOD as COURIER_METHOD

from ..meta import money
from .delivery import delivery_areas, delivery_to
from .orders import address_snapshot
from .shop import Shop

logger = logging.getLogger("erpfornepal.storefront")

REPEAT_DAYS = 7
PRICE_REASON = "Agreed with the customer"


def shop_of(tenant):
    business = resolve_business(tenant)
    if business is None:
        raise ApplicationError("Fill in the business profile first, in Settings.")
    return Shop(SimpleNamespace(business=business))


def _last_ten(field):
    """People and forms write one number many ways: "+977 981-2345678" is 9812345678."""
    return Right(Func(F(field), Value(r"\D"), Value(""), Value("g"), function="regexp_replace"), 10)


def _customers(tenant, phone):
    rows = Customer.objects.filter(tenant=tenant).annotate(a=_last_ten("mobile_phone"), b=_last_ten("phone")).filter(Q(a=phone) | Q(b=phone))
    return rows.exclude(status=CustomerStatus.ARCHIVED).order_by("id")


def areas(shop):
    """Where it can go and what the shop charges there. A shop that has not set
    its delivery areas yet sees the courier's own prices to start from."""
    return delivery_areas(shop) if shop.zones else [{**d, "eta": "", "cod": True} for d in places.delivery_areas()]


def form(shop):
    methods = PaymentMethod.objects.filter(Q(tenant=shop.tenant) | Q(tenant__isnull=True), is_active=True, requires_provider=False)
    return {
        "warehouse": shop.warehouse.name,
        "areas": areas(shop),
        "sources": [{"value": value, "label": label} for value, label in OrderSource.by_hand()],
        "payment_methods": [{"id": str(m.public_id), "name": m.name} for m in methods.exclude(code=COURIER_METHOD).order_by("tenant_id", "id")],
    }


def look_up(tenant, phone):
    """Who this number is, their last address, and what they ordered this week."""
    known = _customers(tenant, phone).first()
    orders = SalesOrder.objects.filter(tenant=tenant).annotate(p=_last_ten("customer_phone_snapshot")).filter(Q(p=phone) | Q(customer=known) if known else Q(p=phone))
    kept = orders.exclude(status__in=[SalesOrderStatus.CANCELLED, SalesOrderStatus.DRAFT]).order_by("-created_at")
    # an order that was cancelled still says where they live
    last = next((o for o in orders.order_by("-created_at")[:10] if (o.shipping_address_snapshot or {}).get("branch")), None)
    counts = orders.aggregate(
        orders=Count("pk", distinct=True),
        returned=Count("pk", distinct=True, filter=Q(shipments__state=ShipmentState.RETURNED)),
        cancelled=Count("pk", distinct=True, filter=Q(status=SalesOrderStatus.CANCELLED)),
    )
    return {
        "customer": known and {"name": known.display_name, "email": known.email, "blocked": known.status == CustomerStatus.SUSPENDED},
        "address": last and {k: last.shipping_address_snapshot.get(k) or "" for k in ("district", "branch", "area", "municipality", "tole", "landmark")},
        "counts": counts,
        "recent": [
            {
                "id": str(o.public_id), "number": o.order_number, "at": o.created_at.isoformat(), "status": o.get_status_display(),
                "source": o.get_source_display(), "total": money(o.total_amount),
            }
            for o in kept.filter(created_at__gte=timezone.now() - timedelta(days=REPEAT_DAYS))[:5]
        ],
    }  # fmt: skip


def _customer(tenant, data):
    known = _customers(tenant, data["phone"]).first()
    if known:
        return known
    first, _, last = data["name"].partition(" ")
    return create_customer(
        tenant=tenant, customer_type=CustomerType.INDIVIDUAL, first_name=first[:100], last_name=last[:100], email=data["email"], mobile_phone=data["phone"]
    )


def _fee(shop, data):
    if data["address"] is None:
        return Decimal("0")
    if data["delivery_fee"] is not None:
        return data["delivery_fee"]
    zone = delivery_to(shop, data["address"]["branch"])
    if zone is None:
        raise ApplicationError("Your website settings have no delivery price for this area. Type the delivery fee.")
    return Decimal(zone["fee"])


@transaction.atomic
def _create(shop, *, data, lines, actor):
    tenant = shop.tenant
    order = create_sales_order(
        tenant=tenant, warehouse=shop.warehouse, branch=shop.warehouse.branch, customer=_customer(tenant, data), created_by=actor,
        currency=tenant.currency, discount_amount=data["discount"], shipping_amount=_fee(shop, data), notes=data["note"],
        internal_notes=data["internal_note"], source=data["source"], request_key=data["request_key"], lines=lines,
    )  # fmt: skip
    if data["discount"] > order.subtotal:
        raise ApplicationError("The discount is more than the goods cost.")
    order.customer_name_snapshot, order.customer_phone_snapshot = data["name"], data["phone"]
    order.customer_email_snapshot = data["email"] or order.customer_email_snapshot
    order.billing_address_snapshot = order.shipping_address_snapshot = (
        address_snapshot(data["address"], name=data["name"], phone=data["phone"]) if data["address"] else {}
    )
    order.save()
    order = confirm_sales_order(sales_order=order, confirmed_by=actor)
    order.refresh_from_db()  # a promotion may have changed the total
    if data["paid_amount"] > 0:
        payment = get_or_create_payment(tenant=tenant, sales_order=order, created_by=actor)
        process_payment(
            payment=payment, payment_method=data["paid_with"], amount=data["paid_amount"], created_by=actor,
            idempotency_key=f"chat-{data['request_key']}", internal_reference=data["paid_reference"],
        )  # fmt: skip
    logger.info("sales.chat_order_created", extra={"sales_order_id": order.pk, "source": order.source})
    return order


def create_chat_order(shop, *, data, lines, actor):
    """Returns (order, created). The same form sent twice gives the first order back."""
    mine = SalesOrder.objects.filter(tenant=shop.tenant, request_key=data["request_key"])
    before = mine.first()
    if before:
        return before, False
    try:
        return _create(shop, data=data, lines=lines, actor=actor), True
    except IntegrityError:
        before = mine.first()
        if before is None:
            raise
        return before, False
