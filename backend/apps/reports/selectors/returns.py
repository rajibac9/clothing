"""
Returns reports (Phase 21 spec sections 41-43). Uses `SalesReturn.
completed_at` as the date basis throughout — a return only becomes a
real financial fact once COMPLETED (Phase 15's own lifecycle), never at
DRAFT/REQUESTED.

RETURN RATE (spec section 42) — one formula, used everywhere it's shown:

    Return Rate = Returned Sales Value / Sales Value x 100

"Sales Value" is `sales_summary()`'s own `gross_sales` for the same
period/scope — the exact figure Sales reports already show, never a
second, independently-computed "sales" number.
"""

from decimal import Decimal

from django.db.models import Count, Sum

from apps.returns.models import ReturnStatus, SalesReturn, SalesReturnLine

from .sales import sales_summary
from ..dates import safe_percentage


def _completed_returns(tenant, period, *, branch=None, warehouse=None):
    qs = SalesReturn.objects.filter(tenant=tenant, status=ReturnStatus.COMPLETED, completed_at__date__gte=period.start_date, completed_at__date__lte=period.end_date)
    if branch is not None:
        qs = qs.filter(sales_order__branch=branch)
    if warehouse is not None:
        qs = qs.filter(warehouse=warehouse)
    return qs


def returns_summary(*, tenant, period, branch=None, warehouse=None):
    returns = _completed_returns(tenant, period, branch=branch, warehouse=warehouse)
    totals = returns.aggregate(returned_value=Sum("total_refund_amount"), return_orders=Count("id"))
    units = SalesReturnLine.objects.filter(sales_return__in=returns).aggregate(units=Sum("quantity"))["units"] or Decimal("0")

    returned_value = totals["returned_value"] or Decimal("0")
    gross_sales = sales_summary(tenant=tenant, period=period, branch=branch, warehouse=warehouse)["gross_sales"]

    return {
        "period": {"from": period.start_date, "to": period.end_date},
        "return_orders": totals["return_orders"] or 0,
        "returned_units": units,
        "returned_value": returned_value,
        "refund_amount": returned_value,  # Phase 15 refunds exactly the return's own total_refund_amount — same figure
        "return_rate_percent": safe_percentage(returned_value, gross_sales),
    }


def return_reasons_report(*, tenant, period, branch=None, warehouse=None):
    returns = _completed_returns(tenant, period, branch=branch, warehouse=warehouse)
    lines = SalesReturnLine.objects.filter(sales_return__in=returns)
    total_value = lines.aggregate(v=Sum("refund_amount"))["v"] or Decimal("0")

    rows = list(lines.values("reason__public_id", "reason__name").annotate(count=Count("id"), units=Sum("quantity"), value=Sum("refund_amount")).order_by("-value"))
    return [
        {
            "reason_id": row["reason__public_id"], "reason_name": row["reason__name"],
            "count": row["count"], "units": row["units"] or Decimal("0"), "value": row["value"] or Decimal("0"),
            "percentage": safe_percentage(row["value"], total_value),
        }
        for row in rows
    ]
