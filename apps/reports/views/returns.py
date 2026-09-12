"""
    GET /api/v1/reports/returns/
    GET /api/v1/reports/returns/reasons/
"""

from ..params import resolve_period_from_request
from ..resolvers import resolve_branch, resolve_warehouse
from ..selectors.returns import return_reasons_report, returns_summary
from .base import ReportAPIView


class ReturnsSummaryView(ReportAPIView):
    permission_code = "reports.returns.view"

    def get(self, request):
        period = resolve_period_from_request(request, request.tenant)
        branch = resolve_branch(request.tenant, request.query_params.get("branch"))
        warehouse = resolve_warehouse(request.tenant, request.query_params.get("warehouse"))
        return self.ok(returns_summary(tenant=request.tenant, period=period, branch=branch, warehouse=warehouse))


class ReturnReasonsReportView(ReportAPIView):
    permission_code = "reports.returns.view"

    def get(self, request):
        period = resolve_period_from_request(request, request.tenant)
        branch = resolve_branch(request.tenant, request.query_params.get("branch"))
        warehouse = resolve_warehouse(request.tenant, request.query_params.get("warehouse"))
        return self.ok(return_reasons_report(tenant=request.tenant, period=period, branch=branch, warehouse=warehouse))
