"""
    GET /api/v1/reports/inventory/
    GET /api/v1/reports/inventory/low-stock/
    GET /api/v1/reports/inventory/out-of-stock/
    GET /api/v1/reports/inventory/movements/     ?product= &warehouse= &period=...
    GET /api/v1/reports/inventory/aging/
    GET /api/v1/reports/inventory/turnover/
"""

from ..exports import CSVExportMixin
from ..params import resolve_period_from_request
from ..resolvers import resolve_brand, resolve_category, resolve_branch, resolve_product, resolve_warehouse
from ..selectors.inventory import (
    inventory_aging_report,
    inventory_dashboard,
    inventory_turnover,
    low_stock_report,
    out_of_stock_report,
    slow_moving_report,
    stock_movement_report,
    variant_stock_report,
)
from .base import ReportAPIView


class InventoryDashboardView(ReportAPIView):
    permission_code = "reports.inventory.view"

    def get(self, request):
        warehouse = resolve_warehouse(request.tenant, request.query_params.get("warehouse"))
        branch = resolve_branch(request.tenant, request.query_params.get("branch"))
        return self.ok(inventory_dashboard(tenant=request.tenant, warehouse=warehouse, branch=branch))


class LowStockReportView(CSVExportMixin, ReportAPIView):
    permission_code = "reports.inventory.view"
    export_permission_code = "reports.inventory.export"
    export_filename = "low-stock-report"

    def get(self, request):
        warehouse = resolve_warehouse(request.tenant, request.query_params.get("warehouse"))
        branch = resolve_branch(request.tenant, request.query_params.get("branch"))
        category = resolve_category(request.tenant, request.query_params.get("category"))
        brand = resolve_brand(request.tenant, request.query_params.get("brand"))
        rows = low_stock_report(
            tenant=request.tenant, warehouse=warehouse, branch=branch, category=category, brand=brand
        )
        return self.maybe_export(request, rows) or self.ok(rows)


class OutOfStockReportView(CSVExportMixin, ReportAPIView):
    permission_code = "reports.inventory.view"
    export_permission_code = "reports.inventory.export"
    export_filename = "out-of-stock-report"

    def get(self, request):
        warehouse = resolve_warehouse(request.tenant, request.query_params.get("warehouse"))
        branch = resolve_branch(request.tenant, request.query_params.get("branch"))
        category = resolve_category(request.tenant, request.query_params.get("category"))
        brand = resolve_brand(request.tenant, request.query_params.get("brand"))
        rows = out_of_stock_report(
            tenant=request.tenant, warehouse=warehouse, branch=branch, category=category, brand=brand
        )
        return self.maybe_export(request, rows) or self.ok(rows)


class StockMovementReportView(CSVExportMixin, ReportAPIView):
    permission_code = "reports.inventory.view"
    export_permission_code = "reports.inventory.export"
    export_filename = "stock-movement-report"

    def get(self, request):
        period = resolve_period_from_request(request, request.tenant)
        product = resolve_product(request.tenant, request.query_params.get("product"))
        warehouse = resolve_warehouse(request.tenant, request.query_params.get("warehouse"))
        rows = stock_movement_report(tenant=request.tenant, period=period, product=product, warehouse=warehouse)
        return self.maybe_export(request, rows) or self.ok(rows)


class InventoryAgingReportView(CSVExportMixin, ReportAPIView):
    permission_code = "reports.inventory.view"
    export_permission_code = "reports.inventory.export"
    export_filename = "inventory-aging-report"

    def get(self, request):
        warehouse = resolve_warehouse(request.tenant, request.query_params.get("warehouse"))
        branch = resolve_branch(request.tenant, request.query_params.get("branch"))
        category = resolve_category(request.tenant, request.query_params.get("category"))
        brand = resolve_brand(request.tenant, request.query_params.get("brand"))
        rows = inventory_aging_report(
            tenant=request.tenant, warehouse=warehouse, branch=branch, category=category, brand=brand
        )
        return self.maybe_export(request, rows) or self.ok(rows)


class InventoryTurnoverView(ReportAPIView):
    permission_code = "reports.inventory.view"

    def get(self, request):
        period = resolve_period_from_request(request, request.tenant)
        warehouse = resolve_warehouse(request.tenant, request.query_params.get("warehouse"))
        branch = resolve_branch(request.tenant, request.query_params.get("branch"))
        return self.ok(inventory_turnover(tenant=request.tenant, period=period, warehouse=warehouse, branch=branch))


class VariantStockReportView(CSVExportMixin, ReportAPIView):
    permission_code = "reports.inventory.view"
    export_permission_code = "reports.inventory.export"
    export_filename = "variant-stock-report"

    def get(self, request):
        warehouse = resolve_warehouse(request.tenant, request.query_params.get("warehouse"))
        branch = resolve_branch(request.tenant, request.query_params.get("branch"))
        category = resolve_category(request.tenant, request.query_params.get("category"))
        brand = resolve_brand(request.tenant, request.query_params.get("brand"))
        product = resolve_product(request.tenant, request.query_params.get("product"))
        size = request.query_params.get("size") or None
        color = request.query_params.get("color") or None
        stock_status = request.query_params.get("stock_status") or None
        rows = variant_stock_report(
            tenant=request.tenant,
            warehouse=warehouse,
            branch=branch,
            category=category,
            brand=brand,
            product=product,
            size=size,
            color=color,
            stock_status=stock_status,
        )
        return self.maybe_export(request, rows) or self.ok(rows)


class SlowMovingReportView(CSVExportMixin, ReportAPIView):
    permission_code = "reports.inventory.view"
    export_permission_code = "reports.inventory.export"
    export_filename = "slow-moving-inventory-report"

    def get(self, request):
        period = resolve_period_from_request(request, request.tenant)
        warehouse = resolve_warehouse(request.tenant, request.query_params.get("warehouse"))
        branch = resolve_branch(request.tenant, request.query_params.get("branch"))
        category = resolve_category(request.tenant, request.query_params.get("category"))
        brand = resolve_brand(request.tenant, request.query_params.get("brand"))
        rows = slow_moving_report(
            tenant=request.tenant,
            period=period,
            warehouse=warehouse,
            branch=branch,
            category=category,
            brand=brand,
        )
        return self.maybe_export(request, rows) or self.ok(rows)
