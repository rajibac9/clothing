"""
    GET /api/v1/reports/expenses/
    GET /api/v1/reports/expenses/by-category/
    GET /api/v1/reports/expenses/trend/
"""

from ..exports import CSVExportMixin
from ..params import resolve_period_from_request, resolve_sort
from ..resolvers import resolve_branch
from ..selectors.expenses import expense_by_category, expense_summary, expense_trend
from .base import ReportAPIView


class ExpenseSummaryView(ReportAPIView):
    permission_code = "reports.expenses.view"

    def get(self, request):
        period = resolve_period_from_request(request, request.tenant)
        branch = resolve_branch(request.tenant, request.query_params.get("branch"))
        return self.ok(expense_summary(tenant=request.tenant, period=period, branch=branch))


class ExpenseByCategoryView(CSVExportMixin, ReportAPIView):
    permission_code = "reports.expenses.view"
    export_permission_code = "reports.expenses.export"
    export_filename = "expense-by-category"

    def get(self, request):
        period = resolve_period_from_request(request, request.tenant)
        branch = resolve_branch(request.tenant, request.query_params.get("branch"))
        rows = expense_by_category(tenant=request.tenant, period=period, branch=branch)
        return self.maybe_export(request, rows) or self.ok(rows)


class ExpenseTrendView(ReportAPIView):
    permission_code = "reports.expenses.view"

    def get(self, request):
        period = resolve_period_from_request(request, request.tenant)
        grouping = resolve_sort(request, {"day", "week", "month", "quarter", "year"}, default="month", param_name="group_by")
        branch = resolve_branch(request.tenant, request.query_params.get("branch"))
        return self.ok(expense_trend(tenant=request.tenant, period=period, grouping=grouping, branch=branch))
