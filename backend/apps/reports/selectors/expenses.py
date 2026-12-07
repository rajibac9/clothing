"""
Expense reports (Phase 21 spec sections 44-46). Source of truth: Phase
16's own `Expense`/`ExpenseCategory`. Only expenses that have actually
reached `PAID` count toward these totals — a DRAFT/SUBMITTED/APPROVED
expense is a commitment, not yet a real cash outflow (mirrors Phase 17's
own posting trigger, `apps.accounting.signals`, which posts an Expense
to the ledger at exactly this same status)."""

from decimal import Decimal

from django.db.models import Sum
from django.db.models.functions import TruncDay, TruncMonth, TruncQuarter, TruncWeek, TruncYear

from apps.expenses.models import Expense, ExpenseStatus

_TRUNC_FUNCS = {"day": TruncDay, "week": TruncWeek, "month": TruncMonth, "quarter": TruncQuarter, "year": TruncYear}


def _paid_expenses(tenant, period, *, branch=None):
    qs = Expense.objects.filter(business__tenant=tenant, status=ExpenseStatus.PAID, expense_date__gte=period.start_date, expense_date__lte=period.end_date)
    if branch is not None:
        qs = qs.filter(branch=branch)
    return qs


def expense_summary(*, tenant, period, branch=None):
    expenses = _paid_expenses(tenant, period, branch=branch)
    total = expenses.aggregate(total=Sum("total_amount"))["total"] or Decimal("0")
    employee_related = expenses.filter(employee__isnull=False).aggregate(total=Sum("total_amount"))["total"] or Decimal("0")
    branch_totals = list(
        expenses.exclude(branch__isnull=True).values("branch__public_id", "branch__name").annotate(total=Sum("total_amount")).order_by("-total")
    )
    return {
        "period": {"from": period.start_date, "to": period.end_date},
        "total_expenses": total,
        "employee_related_expenses": employee_related,
        "operating_expenses": total - employee_related,
        "branch_expenses": [
            {"branch_id": row["branch__public_id"], "branch_name": row["branch__name"], "total": row["total"] or Decimal("0")}
            for row in branch_totals
        ],
    }


def expense_by_category(*, tenant, period, branch=None):
    expenses = _paid_expenses(tenant, period, branch=branch)
    rows = list(expenses.values("category__public_id", "category__name").annotate(total=Sum("total_amount")).order_by("-total"))
    return [{"category_id": row["category__public_id"], "category_name": row["category__name"], "total": row["total"] or Decimal("0")} for row in rows]


def expense_trend(*, tenant, period, grouping="month", branch=None):
    trunc = _TRUNC_FUNCS.get(grouping)
    if trunc is None:
        from common.exceptions.exceptions import ApplicationError

        raise ApplicationError(f"Unknown grouping '{grouping}'.")
    expenses = _paid_expenses(tenant, period, branch=branch)
    rows = expenses.annotate(bucket=trunc("expense_date")).values("bucket", "category__name").annotate(amount=Sum("total_amount")).order_by("bucket")
    return [{"date": row["bucket"], "category": row["category__name"], "amount": row["amount"] or Decimal("0")} for row in rows]
