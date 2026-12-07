"""
    GET /api/v1/reports/branches/
    GET /api/v1/reports/branches/compare/?branch_a=&branch_b=
"""

from common.exceptions.exceptions import ApplicationError

from ..params import resolve_period_from_request
from ..resolvers import resolve_branch
from ..selectors.branches import branch_comparison, branch_performance
from .base import ReportAPIView


class BranchPerformanceView(ReportAPIView):
    permission_code = "reports.branches.view"

    def get(self, request):
        period = resolve_period_from_request(request, request.tenant)
        return self.ok(branch_performance(tenant=request.tenant, period=period))


class BranchComparisonView(ReportAPIView):
    permission_code = "reports.branches.view"

    def get(self, request):
        period = resolve_period_from_request(request, request.tenant)
        branch_a = resolve_branch(request.tenant, request.query_params.get("branch_a"))
        branch_b = resolve_branch(request.tenant, request.query_params.get("branch_b"))
        if branch_a is None or branch_b is None:
            raise ApplicationError("Both branch_a and branch_b are required.")
        return self.ok(branch_comparison(tenant=request.tenant, period=period, branch_a=branch_a, branch_b=branch_b))
