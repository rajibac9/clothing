"""
Customer reports (Phase 21 spec sections 37-40). Definitions used here,
documented once:

    New customer       — Customer.created_at falls inside the period.
    Returning customer — has a COUNTED SalesOrder (see selectors.sales)
                          both inside AND before the period's start.
    Active customer     — has at least one COUNTED order inside the period.
    Inactive customer    — Customer.status == INACTIVE/SUSPENDED/ARCHIVED,
                          OR simply has no order inside the period
                          (reported separately as "no recent purchase").

CUSTOMER LIFETIME VALUE (spec section 40) is HISTORICAL, not predictive
— total net spend to date divided by the customer's tenure in months —
explicitly labeled as a historical average, never presented as future
revenue or "exact accounting data" (spec's own warning).
"""

from decimal import Decimal

from django.db.models import Count, Sum

from apps.customers.models import Customer

from .sales import COUNTED_STATUSES
from ..dates import safe_divide


def customer_dashboard(*, tenant, period):
    customers = Customer.objects.filter(tenant=tenant)
    total_customers = customers.count()
    new_customers = customers.filter(created_at__date__gte=period.start_date, created_at__date__lte=period.end_date).count()

    from apps.sales.models import SalesOrder

    active_customer_ids = set(
        SalesOrder.objects.filter(
            tenant=tenant, status__in=COUNTED_STATUSES, order_date__gte=period.start_date, order_date__lte=period.end_date, customer__isnull=False,
        ).values_list("customer_id", flat=True).distinct()
    )
    returning_customer_ids = set(
        SalesOrder.objects.filter(tenant=tenant, status__in=COUNTED_STATUSES, order_date__lt=period.start_date, customer_id__in=active_customer_ids)
        .values_list("customer_id", flat=True).distinct()
    )

    return {
        "total_customers": total_customers,
        "new_customers": new_customers,
        "active_customers": len(active_customer_ids),
        "returning_customers": len(returning_customer_ids),
        "inactive_customers": total_customers - len(active_customer_ids),
    }


def customer_sales_report(*, tenant, period, customer=None):
    from apps.returns.models import ReturnStatus, SalesReturn
    from apps.sales.models import SalesOrder

    orders = SalesOrder.objects.filter(
        tenant=tenant, status__in=COUNTED_STATUSES, order_date__gte=period.start_date, order_date__lte=period.end_date, customer__isnull=False,
    )
    if customer is not None:
        orders = orders.filter(customer=customer)

    rows = list(orders.values("customer__public_id", "customer__first_name", "customer__last_name", "customer__company_name").annotate(orders=Count("id"), total_spend=Sum("total_amount")).order_by("-total_spend"))

    returns_by_customer = {
        row["sales_order__customer__public_id"]: row["returns"]
        for row in SalesReturn.objects.filter(tenant=tenant, status=ReturnStatus.COMPLETED, completed_at__date__gte=period.start_date, completed_at__date__lte=period.end_date, sales_order__customer__isnull=False)
        .values("sales_order__customer__public_id").annotate(returns=Sum("total_refund_amount"))
    }

    results = []
    for row in rows:
        customer_id = row["customer__public_id"]
        total_spend = row["total_spend"] or Decimal("0")
        returns = returns_by_customer.get(customer_id) or Decimal("0")
        display_name = row["customer__company_name"] or f"{row['customer__first_name']} {row['customer__last_name']}".strip()
        results.append({
            "customer_id": customer_id, "customer_name": display_name,
            "orders": row["orders"], "total_spend": total_spend,
            "average_order": safe_divide(total_spend, row["orders"]),
            "returns": returns, "net_spend": total_spend - returns,
        })
    return results


def top_customers(*, tenant, period, limit=10):
    return customer_sales_report(tenant=tenant, period=period)[:limit]


SEGMENTS = ("new", "returning", "high_value", "inactive", "no_recent_purchase")


def customer_segments(*, tenant, period, high_value_threshold=Decimal("1000")):
    """Spec section 39 — simple, documented filters, never an AI
    segmentation engine. `high_value_threshold` is the net spend, IN THE
    GIVEN PERIOD, above which a customer counts as "high value"."""
    dashboard = customer_dashboard(tenant=tenant, period=period)
    sales_rows = customer_sales_report(tenant=tenant, period=period)
    high_value = [r for r in sales_rows if r["net_spend"] >= high_value_threshold]

    from apps.customers.models import Customer as CustomerModel

    total_customers = CustomerModel.objects.filter(tenant=tenant).count()
    no_recent_purchase = total_customers - len(sales_rows)

    return {
        "new": dashboard["new_customers"],
        "returning": dashboard["returning_customers"],
        "high_value": len(high_value),
        "inactive": dashboard["inactive_customers"],
        "no_recent_purchase": no_recent_purchase,
    }


def customer_lifetime_value(*, tenant, customer):
    from django.utils import timezone as dj_tz

    from apps.returns.models import ReturnStatus, SalesReturn
    from apps.sales.models import SalesOrder

    orders = SalesOrder.objects.filter(tenant=tenant, customer=customer, status__in=COUNTED_STATUSES)
    totals = orders.aggregate(total_spend=Sum("total_amount"), orders=Count("id"))
    total_spend = totals["total_spend"] or Decimal("0")
    returns = SalesReturn.objects.filter(tenant=tenant, sales_order__customer=customer, status=ReturnStatus.COMPLETED).aggregate(r=Sum("total_refund_amount"))["r"] or Decimal("0")
    net_spend = total_spend - returns

    tenure_months = max((dj_tz.now().date() - customer.created_at.date()).days / Decimal("30.44"), Decimal("1"))
    return {
        "customer_id": customer.public_id,
        "total_orders": totals["orders"] or 0,
        "net_spend_to_date": net_spend,
        "tenure_months": tenure_months.quantize(Decimal("0.1")),
        "average_monthly_value": safe_divide(net_spend, tenure_months),
        "is_estimate": True,
        "note": "Historical net spend to date divided by tenure — a documented HISTORICAL average, not a predictive/future-revenue figure.",
    }
