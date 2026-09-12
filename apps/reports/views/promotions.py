"""
    GET /api/v1/reports/promotions/
    GET /api/v1/reports/promotions/coupons/
"""

from ..params import resolve_period_from_request
from ..selectors.promotions import coupon_report, promotion_report
from .base import ReportAPIView


class PromotionReportView(ReportAPIView):
    permission_code = "reports.promotions.view"

    def get(self, request):
        period = resolve_period_from_request(request, request.tenant)
        return self.ok(promotion_report(tenant=request.tenant, period=period))


class CouponReportView(ReportAPIView):
    permission_code = "reports.promotions.view"

    def get(self, request):
        period = resolve_period_from_request(request, request.tenant)
        return self.ok(coupon_report(tenant=request.tenant, period=period))
