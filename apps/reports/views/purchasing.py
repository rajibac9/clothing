"""
    GET /api/v1/reports/purchases/
    GET /api/v1/reports/purchases/trend/
    GET /api/v1/reports/suppliers/
    GET /api/v1/reports/suppliers/performance/
"""

from ..exports import CSVExportMixin
from ..params import resolve_period_from_request, resolve_sort
from ..resolvers import resolve_supplier
from ..selectors.purchasing import purchase_summary, purchase_trend, supplier_performance, supplier_report
from .base import ReportAPIView


class PurchaseSummaryView(ReportAPIView):
    permission_code = "reports.purchases.view"

    def get(self, request):
        period = resolve_period_from_request(request, request.tenant)
        supplier = resolve_supplier(request.tenant, request.query_params.get("supplier"))
        return self.ok(purchase_summary(tenant=request.tenant, period=period, supplier=supplier))


class PurchaseTrendView(ReportAPIView):
    permission_code = "reports.purchases.view"

    def get(self, request):
        period = resolve_period_from_request(request, request.tenant)
        grouping = resolve_sort(request, {"day", "week", "month", "quarter", "year"}, default="month", param_name="group_by")
        supplier = resolve_supplier(request.tenant, request.query_params.get("supplier"))
        return self.ok(purchase_trend(tenant=request.tenant, period=period, grouping=grouping, supplier=supplier))


class SupplierReportView(CSVExportMixin, ReportAPIView):
    permission_code = "reports.suppliers.view"
    export_permission_code = "reports.suppliers.export"
    export_filename = "supplier-report"

    def get(self, request):
        period = resolve_period_from_request(request, request.tenant)
        rows = supplier_report(tenant=request.tenant, period=period)
        return self.maybe_export(request, rows) or self.ok(rows)


class SupplierPerformanceView(ReportAPIView):
    permission_code = "reports.suppliers.view"

    def get(self, request):
        period = resolve_period_from_request(request, request.tenant)
        supplier = resolve_supplier(request.tenant, request.query_params.get("supplier"))
        return self.ok(supplier_performance(tenant=request.tenant, period=period, supplier=supplier))
