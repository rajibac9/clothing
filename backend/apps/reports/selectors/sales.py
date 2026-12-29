"""
Sales reports (Phase 21 spec sections 9-18). Every KPI here has exactly
ONE definition, used everywhere — see docs/reports/REPORT_DEFINITIONS.md
for the full formulas. Nothing here recomputes a total Phase 12 already
owns; everything is read from `SalesOrder`/`SalesOrderLine`'s own
already-frozen commercial fields via database aggregation (spec section
76 — never `SalesOrder.objects.all()` summed in Python).

"COUNTED" STATUSES (spec section 11 — exclude Draft/Cancelled): every
selector here counts a `SalesOrder` the moment it is CONFIRMED and stays
counted through fulfillment/closing — `CONFIRMED` is Phase 12's own
"point of no return" (stock is committed), the same moment Phase 19/20's
own promotion/loyalty engines treat as the real sale. `DRAFT` and
`CANCELLED` are always excluded.

COGS (spec sections 19, 86): `product.cost_price` — the SAME "best-effort,
live, current field" Phase 17's own posting engine uses (see
apps.accounting.services.posting's own docstring) — never a second
valuation engine, never FIFO/weighted-average (this project has none).
"""

from decimal import Decimal

from django.db.models import Count, DecimalField, F, Q, Sum
from django.db.models.functions import TruncDay, TruncMonth, TruncQuarter, TruncWeek, TruncYear

from apps.sales.models import OrderSource, SalesOrder, SalesOrderLine, SalesOrderStatus

from ..dates import calculate_growth, safe_divide, safe_percentage

COUNTED_STATUSES = [s for s in SalesOrderStatus.values if s not in (SalesOrderStatus.DRAFT, SalesOrderStatus.CANCELLED)]

MONEY = DecimalField(max_digits=18, decimal_places=4)


def _base_orders(tenant, period, *, branch=None, warehouse=None):
    qs = SalesOrder.objects.filter(tenant=tenant, status__in=COUNTED_STATUSES, order_date__gte=period.start_date, order_date__lte=period.end_date)
    if branch is not None:
        qs = qs.filter(branch=branch)
    if warehouse is not None:
        qs = qs.filter(warehouse=warehouse)
    return qs


def _base_lines(tenant, period, *, branch=None, warehouse=None):
    qs = SalesOrderLine.objects.filter(
        sales_order__tenant=tenant, sales_order__status__in=COUNTED_STATUSES,
        sales_order__order_date__gte=period.start_date, sales_order__order_date__lte=period.end_date,
    )
    if branch is not None:
        qs = qs.filter(sales_order__branch=branch)
    if warehouse is not None:
        qs = qs.filter(sales_order__warehouse=warehouse)
    return qs


def _returns_value(tenant, period, *, branch=None, warehouse=None):
    from apps.returns.models import ReturnStatus, SalesReturn

    qs = SalesReturn.objects.filter(
        tenant=tenant, status=ReturnStatus.COMPLETED, completed_at__date__gte=period.start_date, completed_at__date__lte=period.end_date,
    )
    if branch is not None:
        qs = qs.filter(sales_order__branch=branch)
    if warehouse is not None:
        qs = qs.filter(warehouse=warehouse)
    return qs.aggregate(total=Sum("total_refund_amount"))["total"] or Decimal("0")


def _cogs_for_lines(lines_qs):
    return lines_qs.aggregate(
        cogs=Sum(F("quantity") * F("product__cost_price"), output_field=MONEY)
    )["cogs"] or Decimal("0")


def sales_summary(*, tenant, period, branch=None, warehouse=None):
    orders = _base_orders(tenant, period, branch=branch, warehouse=warehouse)
    lines = _base_lines(tenant, period, branch=branch, warehouse=warehouse)

    line_totals = lines.aggregate(
        gross=Sum("line_subtotal"), line_discount=Sum("discount_amount"), line_tax=Sum("tax_amount"), units=Sum("quantity"),
    )
    header_totals = orders.aggregate(
        header_discount=Sum("discount_amount"), header_tax=Sum("tax_amount"), shipping=Sum("shipping_amount"), other=Sum("other_charges"),
    )
    order_count = orders.count()

    gross_sales = line_totals["gross"] or Decimal("0")
    discounts = (line_totals["line_discount"] or Decimal("0")) + (header_totals["header_discount"] or Decimal("0"))
    tax = (line_totals["line_tax"] or Decimal("0")) + (header_totals["header_tax"] or Decimal("0"))
    other_charges = (header_totals["shipping"] or Decimal("0")) + (header_totals["other"] or Decimal("0"))
    returns = _returns_value(tenant, period, branch=branch, warehouse=warehouse)
    units_sold = line_totals["units"] or Decimal("0")

    net_sales = gross_sales - discounts - returns
    final_sales = net_sales + tax + other_charges
    cogs = _cogs_for_lines(lines)
    gross_profit = net_sales - cogs

    return {
        "period": {"from": period.start_date, "to": period.end_date},
        "gross_sales": gross_sales,
        "discounts": discounts,
        "returns": returns,
        "net_sales": net_sales,
        "tax": tax,
        "other_charges": other_charges,
        "final_sales": final_sales,
        "cost_of_goods_sold": cogs,
        "gross_profit": gross_profit,
        "margin_percent": safe_percentage(gross_profit, net_sales),
        "total_orders": order_count,
        "items_sold": units_sold,
        "units_per_order": safe_divide(units_sold, order_count, places="0.0001"),
        "average_order_value": safe_divide(net_sales, order_count, places="0.01"),
    }


def sales_summary_with_comparison(*, tenant, period, branch=None, warehouse=None):
    current = sales_summary(tenant=tenant, period=period, branch=branch, warehouse=warehouse)
    previous_period = period.previous()
    previous = sales_summary(tenant=tenant, period=previous_period, branch=branch, warehouse=warehouse)
    return {
        "current": current,
        "previous": previous,
        "growth": {
            "net_sales": calculate_growth(current["net_sales"], previous["net_sales"]),
            "orders": calculate_growth(current["total_orders"], previous["total_orders"]),
            "gross_profit": calculate_growth(current["gross_profit"], previous["gross_profit"]),
        },
    }


_TRUNC_FUNCS = {"day": TruncDay, "week": TruncWeek, "month": TruncMonth, "quarter": TruncQuarter, "year": TruncYear}


def sales_trend(*, tenant, period, grouping="day", branch=None, warehouse=None):
    trunc = _TRUNC_FUNCS.get(grouping)
    if trunc is None:
        from common.exceptions.exceptions import ApplicationError

        raise ApplicationError(f"Unknown grouping '{grouping}'.")

    orders = _base_orders(tenant, period, branch=branch, warehouse=warehouse)
    rows = list(
        orders.annotate(bucket=trunc("order_date"))
        .values("bucket")
        .annotate(sales=Sum("total_amount"), orders=Count("id"))
        .order_by("bucket")
    )

    # Profit needs a per-order-date COGS join, computed separately to
    # avoid a fan-out (SalesOrder JOIN SalesOrderLine JOIN Product would
    # multiply the `sales`/`orders` aggregates above).
    lines = _base_lines(tenant, period, branch=branch, warehouse=warehouse)
    cogs_rows = {
        row["bucket"]: row["cogs"]
        for row in lines.annotate(bucket=trunc("sales_order__order_date"))
        .values("bucket")
        .annotate(cogs=Sum(F("quantity") * F("product__cost_price"), output_field=MONEY))
    }

    return [
        {
            "date": row["bucket"],
            "sales": row["sales"] or Decimal("0"),
            "orders": row["orders"],
            "profit": (row["sales"] or Decimal("0")) - (cogs_rows.get(row["bucket"]) or Decimal("0")),
        }
        for row in rows
    ]


def sales_by_branch(*, tenant, period):
    from apps.returns.models import ReturnStatus, SalesReturn

    orders = _base_orders(tenant, period)
    rows = list(
        orders.values("branch__public_id", "branch__name")
        .annotate(sales=Sum("total_amount"), orders=Count("id"))
        .order_by("-sales")
    )
    lines = _base_lines(tenant, period)
    cogs_by_branch = {
        row["sales_order__branch__public_id"]: row["cogs"]
        for row in lines.values("sales_order__branch__public_id").annotate(cogs=Sum(F("quantity") * F("product__cost_price"), output_field=MONEY))
    }
    returns_by_branch = {
        row["sales_order__branch__public_id"]: row["returns"]
        for row in SalesReturn.objects.filter(
            tenant=tenant, status=ReturnStatus.COMPLETED, completed_at__date__gte=period.start_date, completed_at__date__lte=period.end_date,
        ).values("sales_order__branch__public_id").annotate(returns=Sum("total_refund_amount"))
    }
    results = []
    for row in rows:
        sales = row["sales"] or Decimal("0")
        branch_id = row["branch__public_id"]
        cogs = cogs_by_branch.get(branch_id) or Decimal("0")
        results.append({
            "branch_id": branch_id, "branch_name": row["branch__name"] or "Unassigned",
            "sales": sales, "orders": row["orders"], "returns": returns_by_branch.get(branch_id) or Decimal("0"),
            "profit": sales - cogs, "average_order_value": safe_divide(sales, row["orders"]),
        })
    return results


def sales_by_warehouse(*, tenant, period):
    orders = _base_orders(tenant, period)
    lines = _base_lines(tenant, period)
    rows = list(orders.values("warehouse__public_id", "warehouse__name").annotate(sales=Sum("total_amount"), orders=Count("id")))
    cogs_by_wh = {
        row["sales_order__warehouse__public_id"]: (row["units"] or Decimal("0"), row["cogs"] or Decimal("0"))
        for row in lines.values("sales_order__warehouse__public_id").annotate(
            units=Sum("quantity"), cogs=Sum(F("quantity") * F("product__cost_price"), output_field=MONEY)
        )
    }
    results = []
    for row in rows:
        units, cogs = cogs_by_wh.get(row["warehouse__public_id"], (Decimal("0"), Decimal("0")))
        sales = row["sales"] or Decimal("0")
        results.append({
            "warehouse_id": row["warehouse__public_id"], "warehouse_name": row["warehouse__name"],
            "sales": sales, "units": units, "profit": sales - cogs,
        })
    return results


CHANNELS = [
    ("website", "Website", [OrderSource.WEBSITE]),
    ("chat", "Chat and phone", OrderSource.chat()),
    ("pos", "Till", [OrderSource.POS]),
    ("other", "Other and not said", [OrderSource.WALK_IN, OrderSource.OTHER, ""]),
]


def _channel_row(key, label, rows):
    orders, sales = sum(r["orders"] for r in rows), sum((r["sales"] or Decimal("0") for r in rows), Decimal("0"))
    return {
        "key": key, "label": label, "orders": orders, "sales": sales,
        "average_order": safe_divide(sales, orders), "cancelled": sum(r["cancelled"] for r in rows),
    }  # fmt: skip


def sales_by_channel(*, tenant, period):
    """Where customers ordered (`SalesOrder.source`): four channels, and each
    source by itself. `sales` is what customers were charged, delivery included.
    Cancelled orders are counted beside, never in the money."""
    orders = SalesOrder.objects.filter(tenant=tenant, order_date__gte=period.start_date, order_date__lte=period.end_date)
    counted = Q(status__in=COUNTED_STATUSES)
    rows = {
        row["source"]: row
        for row in orders.values("source").order_by("source").annotate(
            orders=Count("id", filter=counted), sales=Sum("total_amount", filter=counted), cancelled=Count("id", filter=Q(status=SalesOrderStatus.CANCELLED))
        )
    }
    labels = {**dict(OrderSource.choices), "": "Not said"}
    return {
        "channels": [_channel_row(key, label, [rows[s] for s in sources if s in rows]) for key, label, sources in CHANNELS],
        "sources": sorted((_channel_row(s or "not_said", labels[s], [row]) for s, row in rows.items()), key=lambda r: -r["sales"]),
    }


def sales_by_payment_method(*, tenant, period):
    from apps.payments.models import PaymentTransaction, TransactionStatus, TransactionType

    rows = (
        PaymentTransaction.objects.filter(
            tenant=tenant, status=TransactionStatus.SUCCESS, transaction_type=TransactionType.PAYMENT,
            initiated_at__gte=period.start_at, initiated_at__lt=period.end_at,
        )
        .values("payment_method__public_id", "payment_method__name")
        .annotate(amount=Sum("amount"), transactions=Count("id"))
        .order_by("-amount")
    )
    return [
        {"payment_method_id": row["payment_method__public_id"], "payment_method_name": row["payment_method__name"], "amount": row["amount"] or Decimal("0"), "transactions": row["transactions"]}
        for row in rows
    ]


def sales_by_cashier(*, tenant, period):
    from apps.returns.models import ReturnStatus, SalesReturn

    orders = _base_orders(tenant, period).exclude(confirmed_by__isnull=True)
    rows = list(
        orders.values("confirmed_by__public_id", "confirmed_by__email")
        .annotate(orders=Count("id"), sales=Sum("total_amount"))
        .order_by("-sales")
    )
    returns_by_cashier = {
        row["sales_order__confirmed_by__public_id"]: row["returns"]
        for row in SalesReturn.objects.filter(
            tenant=tenant, status=ReturnStatus.COMPLETED, completed_at__date__gte=period.start_date, completed_at__date__lte=period.end_date,
        ).values("sales_order__confirmed_by__public_id").annotate(returns=Sum("total_refund_amount"))
    }
    return [
        {
            "cashier_id": row["confirmed_by__public_id"], "cashier_email": row["confirmed_by__email"],
            "orders": row["orders"], "sales": row["sales"] or Decimal("0"),
            "average_order": safe_divide(row["sales"], row["orders"]),
            "returns": returns_by_cashier.get(row["confirmed_by__public_id"]) or Decimal("0"),
        }
        for row in rows
    ]
