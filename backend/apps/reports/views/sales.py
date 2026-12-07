"""
    GET /api/v1/reports/sales/                ?period= &date_from= &date_to= &branch= &warehouse= &compare=1
    GET /api/v1/reports/sales/trend/           ...&group_by=day|week|month|quarter|year
    GET /api/v1/reports/sales/branches/
    GET /api/v1/reports/sales/warehouses/
    GET /api/v1/reports/sales/channels/
    GET /api/v1/reports/sales/payment-methods/
    GET /api/v1/reports/sales/cashiers/
    GET /api/v1/reports/sales/products/        ...&category= &brand= &sort_by=revenue|units|profit|margin&limit=
    GET /api/v1/reports/sales/products/top/
    GET /api/v1/reports/sales/products/worst/
    GET /api/v1/reports/sales/categories/
    GET /api/v1/reports/sales/brands/
    GET /api/v1/reports/sales/variants/        ...&product=
"""

from ..constants import PRODUCT_SORT_FIELDS
from ..exports import CSVExportMixin
from ..params import resolve_period_from_request, resolve_top_n, resolve_sort
from ..resolvers import resolve_branch, resolve_brand, resolve_category, resolve_product, resolve_warehouse
from ..selectors import products as product_selectors
from ..selectors.sales import (
    sales_by_branch, sales_by_cashier, sales_by_channel, sales_by_payment_method, sales_by_warehouse,
    sales_summary, sales_summary_with_comparison, sales_trend,
)
from .base import ReportAPIView


class SalesSummaryView(ReportAPIView):
    permission_code = "reports.sales.view"

    def get(self, request):
        period = resolve_period_from_request(request, request.tenant)
        branch = resolve_branch(request.tenant, request.query_params.get("branch"))
        warehouse = resolve_warehouse(request.tenant, request.query_params.get("warehouse"))
        if request.query_params.get("compare"):
            return self.ok(sales_summary_with_comparison(tenant=request.tenant, period=period, branch=branch, warehouse=warehouse))
        return self.ok(sales_summary(tenant=request.tenant, period=period, branch=branch, warehouse=warehouse))


class SalesTrendView(ReportAPIView):
    permission_code = "reports.sales.view"

    def get(self, request):
        period = resolve_period_from_request(request, request.tenant)
        grouping = resolve_sort(request, {"day", "week", "month", "quarter", "year"}, default="day", param_name="group_by")
        branch = resolve_branch(request.tenant, request.query_params.get("branch"))
        warehouse = resolve_warehouse(request.tenant, request.query_params.get("warehouse"))
        return self.ok(sales_trend(tenant=request.tenant, period=period, grouping=grouping, branch=branch, warehouse=warehouse))


class SalesByBranchView(ReportAPIView):
    permission_code = "reports.sales.view"

    def get(self, request):
        period = resolve_period_from_request(request, request.tenant)
        return self.ok(sales_by_branch(tenant=request.tenant, period=period))


class SalesByWarehouseView(ReportAPIView):
    permission_code = "reports.sales.view"

    def get(self, request):
        period = resolve_period_from_request(request, request.tenant)
        return self.ok(sales_by_warehouse(tenant=request.tenant, period=period))


class SalesByChannelView(ReportAPIView):
    permission_code = "reports.sales.view"

    def get(self, request):
        period = resolve_period_from_request(request, request.tenant)
        return self.ok(sales_by_channel(tenant=request.tenant, period=period))


class SalesByPaymentMethodView(ReportAPIView):
    permission_code = "reports.sales.view"

    def get(self, request):
        period = resolve_period_from_request(request, request.tenant)
        return self.ok(sales_by_payment_method(tenant=request.tenant, period=period))


class SalesByCashierView(ReportAPIView):
    permission_code = "reports.sales.view"

    def get(self, request):
        period = resolve_period_from_request(request, request.tenant)
        return self.ok(sales_by_cashier(tenant=request.tenant, period=period))


class ProductSalesReportView(CSVExportMixin, ReportAPIView):
    permission_code = "reports.sales.view"
    export_permission_code = "reports.sales.export"
    export_filename = "product-sales-report"

    def get(self, request):
        period = resolve_period_from_request(request, request.tenant)
        branch = resolve_branch(request.tenant, request.query_params.get("branch"))
        warehouse = resolve_warehouse(request.tenant, request.query_params.get("warehouse"))
        category = resolve_category(request.tenant, request.query_params.get("category"))
        brand = resolve_brand(request.tenant, request.query_params.get("brand"))
        rows = product_selectors.product_sales_report(tenant=request.tenant, period=period, branch=branch, warehouse=warehouse, category=category, brand=brand)
        return self.maybe_export(request, rows) or self.ok(rows)


class TopProductsView(CSVExportMixin, ReportAPIView):
    permission_code = "reports.sales.view"
    export_permission_code = "reports.sales.export"
    export_filename = "top-products-report"

    def get(self, request):
        period = resolve_period_from_request(request, request.tenant)
        branch = resolve_branch(request.tenant, request.query_params.get("branch"))
        warehouse = resolve_warehouse(request.tenant, request.query_params.get("warehouse"))
        category = resolve_category(request.tenant, request.query_params.get("category"))
        brand = resolve_brand(request.tenant, request.query_params.get("brand"))
        sort_by = resolve_sort(request, PRODUCT_SORT_FIELDS, default="revenue")
        limit = resolve_top_n(request)
        rows = product_selectors.top_products(
            tenant=request.tenant,
            period=period,
            sort_by=sort_by,
            limit=limit,
            branch=branch,
            warehouse=warehouse,
            category=category,
            brand=brand,
        )
        return self.maybe_export(request, rows) or self.ok(rows)


class WorstProductsView(CSVExportMixin, ReportAPIView):
    permission_code = "reports.sales.view"
    export_permission_code = "reports.sales.export"
    export_filename = "worst-products-report"

    def get(self, request):
        period = resolve_period_from_request(request, request.tenant)
        branch = resolve_branch(request.tenant, request.query_params.get("branch"))
        warehouse = resolve_warehouse(request.tenant, request.query_params.get("warehouse"))
        category = resolve_category(request.tenant, request.query_params.get("category"))
        brand = resolve_brand(request.tenant, request.query_params.get("brand"))
        sort_by = resolve_sort(request, PRODUCT_SORT_FIELDS, default="revenue")
        limit = resolve_top_n(request)
        rows = product_selectors.worst_performing_products(
            tenant=request.tenant,
            period=period,
            sort_by=sort_by,
            limit=limit,
            branch=branch,
            warehouse=warehouse,
            category=category,
            brand=brand,
        )
        return self.maybe_export(request, rows) or self.ok(rows)


class CategoryReportView(CSVExportMixin, ReportAPIView):
    permission_code = "reports.sales.view"
    export_permission_code = "reports.sales.export"
    export_filename = "sales-by-category"

    def get(self, request):
        period = resolve_period_from_request(request, request.tenant)
        branch = resolve_branch(request.tenant, request.query_params.get("branch"))
        warehouse = resolve_warehouse(request.tenant, request.query_params.get("warehouse"))
        rows = product_selectors.category_report(tenant=request.tenant, period=period, branch=branch, warehouse=warehouse)
        return self.maybe_export(request, rows) or self.ok(rows)


class BrandReportView(CSVExportMixin, ReportAPIView):
    permission_code = "reports.sales.view"
    export_permission_code = "reports.sales.export"
    export_filename = "sales-by-brand"

    def get(self, request):
        period = resolve_period_from_request(request, request.tenant)
        branch = resolve_branch(request.tenant, request.query_params.get("branch"))
        warehouse = resolve_warehouse(request.tenant, request.query_params.get("warehouse"))
        rows = product_selectors.brand_report(tenant=request.tenant, period=period, branch=branch, warehouse=warehouse)
        return self.maybe_export(request, rows) or self.ok(rows)


class VariantReportView(CSVExportMixin, ReportAPIView):
    permission_code = "reports.sales.view"
    export_permission_code = "reports.sales.export"
    export_filename = "variant-sales-report"

    def get(self, request):
        period = resolve_period_from_request(request, request.tenant)
        product = resolve_product(request.tenant, request.query_params.get("product"))
        branch = resolve_branch(request.tenant, request.query_params.get("branch"))
        warehouse = resolve_warehouse(request.tenant, request.query_params.get("warehouse"))
        category = resolve_category(request.tenant, request.query_params.get("category"))
        brand = resolve_brand(request.tenant, request.query_params.get("brand"))
        sort_by = resolve_sort(request, PRODUCT_SORT_FIELDS, default="revenue")
        rows = product_selectors.variant_report(
            tenant=request.tenant,
            period=period,
            product=product,
            branch=branch,
            warehouse=warehouse,
            category=category,
            brand=brand,
            sort_by=sort_by,
        )
        return self.maybe_export(request, rows) or self.ok(rows)


class SalesBySizeView(CSVExportMixin, ReportAPIView):
    permission_code = "reports.sales.view"
    export_permission_code = "reports.sales.export"
    export_filename = "sales-by-size-report"

    def get(self, request):
        period = resolve_period_from_request(request, request.tenant)
        product = resolve_product(request.tenant, request.query_params.get("product"))
        branch = resolve_branch(request.tenant, request.query_params.get("branch"))
        warehouse = resolve_warehouse(request.tenant, request.query_params.get("warehouse"))
        category = resolve_category(request.tenant, request.query_params.get("category"))
        brand = resolve_brand(request.tenant, request.query_params.get("brand"))
        rows = product_selectors.attribute_sales_report(
            tenant=request.tenant,
            period=period,
            attribute_code="size",
            branch=branch,
            warehouse=warehouse,
            category=category,
            brand=brand,
            product=product,
        )
        return self.maybe_export(request, rows) or self.ok(rows)


class SalesByColorView(CSVExportMixin, ReportAPIView):
    permission_code = "reports.sales.view"
    export_permission_code = "reports.sales.export"
    export_filename = "sales-by-color-report"

    def get(self, request):
        period = resolve_period_from_request(request, request.tenant)
        product = resolve_product(request.tenant, request.query_params.get("product"))
        branch = resolve_branch(request.tenant, request.query_params.get("branch"))
        warehouse = resolve_warehouse(request.tenant, request.query_params.get("warehouse"))
        category = resolve_category(request.tenant, request.query_params.get("category"))
        brand = resolve_brand(request.tenant, request.query_params.get("brand"))
        rows = product_selectors.attribute_sales_report(
            tenant=request.tenant,
            period=period,
            attribute_code="color",
            branch=branch,
            warehouse=warehouse,
            category=category,
            brand=brand,
            product=product,
        )
        return self.maybe_export(request, rows) or self.ok(rows)
