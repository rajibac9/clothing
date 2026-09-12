"""
Employee reports (Phase 21 spec section 55). Sales attribution reads
`SalesOrder.confirmed_by` (the `User` who confirmed the sale — the same
field `selectors.sales.sales_by_cashier()` groups by), joined to
`Employee.user` where a link exists (Phase 18's own optional, never
auto-created, User link) — NEVER payroll-sensitive fields
(`EmployeeCompensationProfile` is not read anywhere in this module).
"""

from decimal import Decimal

from django.db.models import Count, Sum

from apps.employees.models import Employee

from .sales import COUNTED_STATUSES
from ..dates import safe_divide


def employee_sales_report(*, tenant, period, employee=None):
    from apps.returns.models import ReturnStatus, SalesReturn
    from apps.sales.models import SalesOrder

    employees = Employee.objects.filter(business__tenant=tenant, user__isnull=False)
    if employee is not None:
        employees = employees.filter(pk=employee.pk)

    user_to_employee = {e.user_id: e for e in employees}
    if not user_to_employee:
        return []

    orders = SalesOrder.objects.filter(
        tenant=tenant, status__in=COUNTED_STATUSES, order_date__gte=period.start_date, order_date__lte=period.end_date,
        confirmed_by_id__in=user_to_employee.keys(),
    )
    rows = list(orders.values("confirmed_by_id").annotate(orders=Count("id"), sales=Sum("total_amount")))

    returns_by_user = {
        row["sales_order__confirmed_by_id"]: row["returns"]
        for row in SalesReturn.objects.filter(
            tenant=tenant, status=ReturnStatus.COMPLETED, completed_at__date__gte=period.start_date, completed_at__date__lte=period.end_date,
            sales_order__confirmed_by_id__in=user_to_employee.keys(),
        ).values("sales_order__confirmed_by_id").annotate(returns=Sum("total_refund_amount"))
    }

    results = []
    for row in rows:
        emp = user_to_employee[row["confirmed_by_id"]]
        sales = row["sales"] or Decimal("0")
        results.append({
            "employee_id": emp.public_id, "employee_name": emp.display_name,
            "orders": row["orders"], "sales": sales, "average_order": safe_divide(sales, row["orders"]),
            "returns": returns_by_user.get(row["confirmed_by_id"]) or Decimal("0"),
        })
    return sorted(results, key=lambda r: r["sales"], reverse=True)
