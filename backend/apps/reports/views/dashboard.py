"""
    GET /api/v1/reports/dashboard/
    GET /api/v1/reports/dashboard/recent-activity/
"""

from apps.roles.engine import has_permission

from ..selectors.dashboard import business_dashboard, recent_activity
from .base import ReportAPIView


class DashboardView(ReportAPIView):
    permission_code = "reports.dashboard.view"

    def get(self, request):
        include_advanced = has_permission(request.user, request.tenant, "reports.advanced.view")
        data = business_dashboard(tenant=request.tenant, business=self.business(request), include_advanced=include_advanced)
        return self.ok(data)


class RecentActivityView(ReportAPIView):
    permission_code = "reports.dashboard.view"

    def get(self, request):
        return self.ok(recent_activity(tenant=request.tenant))
