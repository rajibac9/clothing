"""
    GET /api/v1/reports/payments/
    GET /api/v1/reports/payments/reconciliation/
"""

from ..exports import CSVExportMixin
from ..params import resolve_period_from_request
from ..selectors.payments import payment_reconciliation_report, payment_report
from .base import ReportAPIView


class PaymentReportView(CSVExportMixin, ReportAPIView):
    permission_code = "reports.payments.view"
    export_permission_code = "reports.payments.export"
    export_filename = "payment-report"

    def get(self, request):
        period = resolve_period_from_request(request, request.tenant)
        rows = payment_report(tenant=request.tenant, period=period)
        return self.maybe_export(request, rows) or self.ok(rows)


class PaymentReconciliationView(ReportAPIView):
    permission_code = "reports.payments.view"

    def get(self, request):
        period = resolve_period_from_request(request, request.tenant)
        return self.ok(payment_reconciliation_report(tenant=request.tenant, period=period))
