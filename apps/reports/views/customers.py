"""
    GET /api/v1/reports/customers/
    GET /api/v1/reports/customers/sales/
    GET /api/v1/reports/customers/top/
    GET /api/v1/reports/customers/segments/
    GET /api/v1/reports/customers/{id}/lifetime-value/
"""

from ..exports import CSVExportMixin
from ..params import resolve_period_from_request, resolve_top_n
from ..resolvers import resolve_customer
from ..selectors.customers import customer_dashboard, customer_lifetime_value, customer_sales_report, customer_segments, top_customers
from .base import ReportAPIView


class CustomerDashboardView(ReportAPIView):
    permission_code = "reports.customers.view"

    def get(self, request):
        period = resolve_period_from_request(request, request.tenant)
        return self.ok(customer_dashboard(tenant=request.tenant, period=period))


class CustomerSalesReportView(CSVExportMixin, ReportAPIView):
    permission_code = "reports.customers.view"
    export_permission_code = "reports.customers.export"
    export_filename = "customer-sales-report"

    def get(self, request):
        period = resolve_period_from_request(request, request.tenant)
        customer = resolve_customer(request.tenant, request.query_params.get("customer"))
        rows = customer_sales_report(tenant=request.tenant, period=period, customer=customer)
        return self.maybe_export(request, rows) or self.ok(rows)


class TopCustomersView(ReportAPIView):
    permission_code = "reports.customers.view"

    def get(self, request):
        period = resolve_period_from_request(request, request.tenant)
        limit = resolve_top_n(request)
        return self.ok(top_customers(tenant=request.tenant, period=period, limit=limit))


class CustomerSegmentsView(ReportAPIView):
    permission_code = "reports.customers.view"

    def get(self, request):
        period = resolve_period_from_request(request, request.tenant)
        return self.ok(customer_segments(tenant=request.tenant, period=period))


class CustomerLifetimeValueView(ReportAPIView):
    permission_code = "reports.customers.view"

    def get(self, request, customer_id=None):
        customer = resolve_customer(request.tenant, customer_id)
        return self.ok(customer_lifetime_value(tenant=request.tenant, customer=customer))
