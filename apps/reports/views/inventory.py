"""
    GET /api/v1/reports/inventory/
    GET /api/v1/reports/inventory/low-stock/
    GET /api/v1/reports/inventory/out-of-stock/
    GET /api/v1/reports/inventory/movements/     ?product= &warehouse= &period=...
    GET /api/v1/reports/inventory/aging/
    GET /api/v1/reports/inventory/turnover/
"""

from ..params import resolve_period_from_request
from ..resolvers import resolve_brand, resolve_category, resolve_branch, resolve_product, resolve_warehouse
from ..selectors.inventory import inventory_aging_report, inventory_dashboard, inventory_turnover, low_stock_report, out_of_stock_report, stock_movement_report
from .base import ReportAPIView


class InventoryDashboardView(ReportAPIView):
    permission_code = "reports.inventory.view"

    def get(self, request):
        warehouse = resolve_warehouse(request.tenant, request.query_params.get("warehouse"))
        branch = resolve_branch(request.tenant, request.query_params.get("branch"))
        return self.ok(inventory_dashboard(tenant=request.tenant, warehouse=warehouse, branch=branch))


class LowStockReportView(ReportAPIView):
    permission_code = "reports.inventory.view"

    def get(self, request):
        warehouse = resolve_warehouse(request.tenant, request.query_params.get("warehouse"))
        branch = resolve_branch(request.tenant, request.query_params.get("branch"))
        return self.ok(low_stock_report(tenant=request.tenant, warehouse=warehouse, branch=branch))


class OutOfStockReportView(ReportAPIView):
    permission_code = "reports.inventory.view"

    def get(self, request):
        warehouse = resolve_warehouse(request.tenant, request.query_params.get("warehouse"))
        branch = resolve_branch(request.tenant, request.query_params.get("branch"))
        category = resolve_category(request.tenant, request.query_params.get("category"))
        brand = resolve_brand(request.tenant, request.query_params.get("brand"))
        return self.ok(out_of_stock_report(tenant=request.tenant, warehouse=warehouse, branch=branch, category=category, brand=brand))


class StockMovementReportView(ReportAPIView):
    permission_code = "reports.inventory.view"

    def get(self, request):
        period = resolve_period_from_request(request, request.tenant)
        product = resolve_product(request.tenant, request.query_params.get("product"))
        warehouse = resolve_warehouse(request.tenant, request.query_params.get("warehouse"))
        return self.ok(stock_movement_report(tenant=request.tenant, period=period, product=product, warehouse=warehouse))


class InventoryAgingReportView(ReportAPIView):
    permission_code = "reports.inventory.view"

    def get(self, request):
        warehouse = resolve_warehouse(request.tenant, request.query_params.get("warehouse"))
        branch = resolve_branch(request.tenant, request.query_params.get("branch"))
        return self.ok(inventory_aging_report(tenant=request.tenant, warehouse=warehouse, branch=branch))


class InventoryTurnoverView(ReportAPIView):
    permission_code = "reports.inventory.view"

    def get(self, request):
        period = resolve_period_from_request(request, request.tenant)
        warehouse = resolve_warehouse(request.tenant, request.query_params.get("warehouse"))
        branch = resolve_branch(request.tenant, request.query_params.get("branch"))
        return self.ok(inventory_turnover(tenant=request.tenant, period=period, warehouse=warehouse, branch=branch))
