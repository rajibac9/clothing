"""What the platform needs to know about all its shops at once. Sums and counts
only: no shopper, no address, no product. For more, open the shop."""

from datetime import timedelta
from decimal import Decimal

from django.db.models import Count, F, IntegerField, Max, Min, OuterRef, Prefetch, Q, Subquery, Sum
from django.db.models.functions import Coalesce
from django.utils import timezone

from apps.reports.selectors.sales import COUNTED_STATUSES, MONEY
from apps.sales.models import SalesOrder, SalesOrderStatus
from apps.settings.models import Store
from apps.shipping.models import Shipment, ShipmentState
from apps.shipping.services import cash
from apps.storefront.models import OnlineOrder
from apps.storefront.services import online_pay
from apps.tenants.models import MembershipRole, MembershipStatus, Tenant, TenantMembership, TenantStatus

from .models import PlatformEvent

ZERO = Decimal("0")
DAYS = 30
CALL_WITHIN = timedelta(hours=3)  # an order is held for a day; this long without a call and it cools
QUIET_AFTER = timedelta(hours=48)  # a working website asks for something every few hours at least


def waiting_orders():
    """Website orders the shop has not called about yet. One that still has to be paid is not waiting for a call."""
    return OnlineOrder.objects.filter(accepted_at=None, expired_at=None, sales_order__status=SalesOrderStatus.CONFIRMED).exclude(online_pay.UNPAID)


def _of_shop(rows, what, output):
    return Subquery(rows.filter(tenant=OuterRef("pk")).order_by().values("tenant").annotate(n=what).values("n"), output_field=output)


def shops():
    recent = SalesOrder.objects.filter(status__in=COUNTED_STATUSES, order_date__gt=timezone.now().date() - timedelta(days=DAYS))
    sites = Store.objects.annotate(last_seen_at=Max("api_credentials__last_used_at")).order_by("domain")
    return (
        Tenant.objects.annotate(
            online_orders=Coalesce(_of_shop(OnlineOrder.objects.all(), Count("pk"), IntegerField()), 0),
            waiting_orders=Coalesce(_of_shop(waiting_orders(), Count("pk"), IntegerField()), 0),
            last_order_at=Subquery(SalesOrder.objects.filter(tenant=OuterRef("pk"), status__in=COUNTED_STATUSES).order_by("-created_at").values("created_at")[:1]),
            sales=Coalesce(_of_shop(recent, Sum("total_amount"), MONEY), ZERO, output_field=MONEY),
        )
        .select_related("business_profile")
        .prefetch_related(
            Prefetch("business_profile__settings_store_set", queryset=sites, to_attr="connected_sites"),
            Prefetch("memberships", queryset=owners().select_related("user"), to_attr="owners"),
        )
        .order_by("-waiting_orders", "name")
    )


def owners():
    return TenantMembership.objects.filter(role=MembershipRole.OWNER, status=MembershipStatus.ACTIVE).order_by("joined_at", "pk")


def find(rows, *, term="", status=""):
    term = term.replace("\x00", "").strip()
    if term:
        by_site = Store.objects.filter(domain__icontains=term).values("business__tenant")
        by_owner = owners().filter(user__email__icontains=term).values("tenant")
        rows = rows.filter(Q(name__icontains=term) | Q(email__icontains=term) | Q(phone__icontains=term) | Q(pk__in=by_site) | Q(pk__in=by_owner))
    return rows.filter(status=status) if status in TenantStatus.values else rows


def _sales(start, end):
    """[{day, amount, orders}] for the days in which something was sold."""
    return (
        SalesOrder.objects.filter(status__in=COUNTED_STATUSES, order_date__gte=start, order_date__lte=end)
        .order_by()
        .values(day=F("order_date"))
        .annotate(amount=Sum("total_amount"), orders=Count("pk"))
        .order_by("day")
    )


def overview():
    now = timezone.now()
    today = now.date()
    start = today - timedelta(days=DAYS - 1)
    days = {row["day"]: row for row in _sales(start, today)}
    before = _sales(start - timedelta(days=DAYS), start - timedelta(days=1)).aggregate(total=Sum("amount"))["total"] or ZERO
    held = [{"shop": r["tenant__public_id"], "shop_name": r["tenant__name"], "amount": r["received"] - r["fees"], "since": r["since"]} for r in cash.shops_to_pay()]
    with_couriers = Shipment.objects.filter(cash.CASH_LEFT).aggregate(cash=Sum(F("cod_amount") - F("cod_settled")), parcels=Count("pk"), since=Min("delivered_at"))
    shop = {"shop": F("tenant__public_id"), "shop_name": F("tenant__name")}
    late = waiting_orders().filter(created_at__lt=now - CALL_WITHIN).order_by().values(**shop)
    unsure = Shipment.objects.filter(state=ShipmentState.UNSURE).order_by().values(**shop)
    open_shops = Q(status__in=TenantStatus.accessible_statuses())
    return {
        "shops": dict(Tenant.objects.order_by().values_list("status").annotate(n=Count("pk"))),
        "new_shops": Tenant.objects.filter(created_at__gt=now - timedelta(days=DAYS)).count(),
        "sales": {
            "amount": sum((d["amount"] for d in days.values()), ZERO),
            "orders": sum(d["orders"] for d in days.values()),
            "before": before,
            "days": [
                {"day": day, "amount": days[day]["amount"] if day in days else ZERO, "orders": days[day]["orders"] if day in days else 0}
                for day in (start + timedelta(days=n) for n in range(DAYS))
            ],
        },
        "best": [{"shop": t.public_id, "shop_name": t.name, "amount": t.sales} for t in shops().filter(sales__gt=0).order_by("-sales", "name")[:5]],
        "money": {
            "with_couriers": with_couriers["cash"] or ZERO,
            "parcels": with_couriers["parcels"],
            "since": with_couriers["since"],
            "to_pay": sum((h["amount"] for h in held if h["amount"] > 0), ZERO),
        },
        "todo": {
            "orders_waiting": list(late.annotate(count=Count("pk"), since=Min("created_at")).order_by("since")),
            "parcels_unsure": list(unsure.annotate(count=Count("pk"), since=Min("created_at")).order_by("since")),
            "shops_to_pay": [h for h in held if h["amount"] > 0],
            "quiet_sites": list(
                Store.objects.filter(is_active=True, business__tenant__in=Tenant.objects.filter(open_shops))
                .annotate(since=Max("api_credentials__last_used_at"))
                .filter(Q(since=None) | Q(since__lt=now - QUIET_AFTER))
                .order_by("since", "domain")
                .values("domain", "since", shop=F("business__tenant__public_id"), shop_name=F("business__tenant__name"))
            ),
            "owners_away": [
                {"shop": m.tenant.public_id, "shop_name": m.tenant.name, "email": m.user.email, "since": m.joined_at}
                for m in owners().filter(tenant__in=Tenant.objects.filter(open_shops), user__last_login=None).select_related("tenant", "user")
            ],
        },
        "events": PlatformEvent.objects.select_related("tenant", "actor")[:12],
    }
