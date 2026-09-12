"""
    GET /api/v1/reports/loyalty/
    GET /api/v1/reports/loyalty/tiers/
"""

from ..params import resolve_period_from_request
from ..selectors.loyalty import loyalty_summary, loyalty_tier_distribution
from .base import ReportAPIView


class LoyaltyReportView(ReportAPIView):
    permission_code = "reports.loyalty.view"

    def get(self, request):
        period = resolve_period_from_request(request, request.tenant)
        return self.ok(loyalty_summary(tenant=request.tenant, period=period))


class LoyaltyTierReportView(ReportAPIView):
    permission_code = "reports.loyalty.view"

    def get(self, request):
        return self.ok(loyalty_tier_distribution(tenant=request.tenant))
