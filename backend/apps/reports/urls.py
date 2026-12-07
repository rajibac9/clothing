"""Phase 21 spec section 71's own suggested URL shape, adapted to this
project's `path()`-based convention (no ViewSets — every report here is
a plain, read-only `APIView`, spec section 5)."""

from django.urls import path

from . import views

urlpatterns = [
    path("reports/dashboard/", views.DashboardView.as_view(), name="reports-dashboard"),
    path("reports/dashboard/recent-activity/", views.RecentActivityView.as_view(), name="reports-recent-activity"),

    path("reports/sales/", views.SalesSummaryView.as_view(), name="reports-sales"),
    path("reports/sales/trend/", views.SalesTrendView.as_view(), name="reports-sales-trend"),
    path("reports/sales/branches/", views.SalesByBranchView.as_view(), name="reports-sales-branches"),
    path("reports/sales/warehouses/", views.SalesByWarehouseView.as_view(), name="reports-sales-warehouses"),
    path("reports/sales/channels/", views.SalesByChannelView.as_view(), name="reports-sales-channels"),
    path("reports/sales/payment-methods/", views.SalesByPaymentMethodView.as_view(), name="reports-sales-payment-methods"),
    path("reports/sales/cashiers/", views.SalesByCashierView.as_view(), name="reports-sales-cashiers"),
    path("reports/sales/products/", views.ProductSalesReportView.as_view(), name="reports-sales-products"),
    path("reports/sales/products/top/", views.TopProductsView.as_view(), name="reports-sales-products-top"),
    path("reports/sales/products/worst/", views.WorstProductsView.as_view(), name="reports-sales-products-worst"),
    path("reports/sales/categories/", views.CategoryReportView.as_view(), name="reports-sales-categories"),
    path("reports/sales/brands/", views.BrandReportView.as_view(), name="reports-sales-brands"),
    path("reports/sales/variants/", views.VariantReportView.as_view(), name="reports-sales-variants"),
    path("reports/sales/by-size/", views.SalesBySizeView.as_view(), name="reports-sales-by-size"),
    path("reports/sales/by-color/", views.SalesByColorView.as_view(), name="reports-sales-by-color"),

    path("reports/inventory/", views.InventoryDashboardView.as_view(), name="reports-inventory"),
    path("reports/inventory/variants/", views.VariantStockReportView.as_view(), name="reports-inventory-variants"),
    path("reports/inventory/slow-moving/", views.SlowMovingReportView.as_view(), name="reports-inventory-slow-moving"),
    path("reports/inventory/low-stock/", views.LowStockReportView.as_view(), name="reports-inventory-low-stock"),
    path("reports/inventory/out-of-stock/", views.OutOfStockReportView.as_view(), name="reports-inventory-out-of-stock"),
    path("reports/inventory/movements/", views.StockMovementReportView.as_view(), name="reports-inventory-movements"),
    path("reports/inventory/aging/", views.InventoryAgingReportView.as_view(), name="reports-inventory-aging"),
    path("reports/inventory/turnover/", views.InventoryTurnoverView.as_view(), name="reports-inventory-turnover"),

    path("reports/purchases/", views.PurchaseSummaryView.as_view(), name="reports-purchases"),
    path("reports/purchases/trend/", views.PurchaseTrendView.as_view(), name="reports-purchases-trend"),
    path("reports/suppliers/", views.SupplierReportView.as_view(), name="reports-suppliers"),
    path("reports/suppliers/performance/", views.SupplierPerformanceView.as_view(), name="reports-suppliers-performance"),

    path("reports/customers/", views.CustomerDashboardView.as_view(), name="reports-customers"),
    path("reports/customers/sales/", views.CustomerSalesReportView.as_view(), name="reports-customers-sales"),
    path("reports/customers/top/", views.TopCustomersView.as_view(), name="reports-customers-top"),
    path("reports/customers/segments/", views.CustomerSegmentsView.as_view(), name="reports-customers-segments"),
    path("reports/customers/<uuid:customer_id>/lifetime-value/", views.CustomerLifetimeValueView.as_view(), name="reports-customers-clv"),

    path("reports/returns/", views.ReturnsSummaryView.as_view(), name="reports-returns"),
    path("reports/returns/reasons/", views.ReturnReasonsReportView.as_view(), name="reports-returns-reasons"),

    path("reports/expenses/", views.ExpenseSummaryView.as_view(), name="reports-expenses"),
    path("reports/expenses/by-category/", views.ExpenseByCategoryView.as_view(), name="reports-expenses-by-category"),
    path("reports/expenses/trend/", views.ExpenseTrendView.as_view(), name="reports-expenses-trend"),

    path("reports/financial/profit-loss/", views.ProfitAndLossView.as_view(), name="reports-financial-pnl"),
    path("reports/financial/balance-sheet/", views.BalanceSheetView.as_view(), name="reports-financial-balance-sheet"),
    path("reports/financial/trial-balance/", views.TrialBalanceView.as_view(), name="reports-financial-trial-balance"),
    path("reports/financial/cash-flow/", views.CashFlowView.as_view(), name="reports-financial-cash-flow"),
    path("reports/financial/receivables/", views.AccountsReceivableView.as_view(), name="reports-financial-receivables"),
    path("reports/financial/payables/", views.AccountsPayableView.as_view(), name="reports-financial-payables"),
    path("reports/financial/tax/", views.TaxReportView.as_view(), name="reports-financial-tax"),

    path("reports/payments/", views.PaymentReportView.as_view(), name="reports-payments"),
    path("reports/payments/reconciliation/", views.PaymentReconciliationView.as_view(), name="reports-payments-reconciliation"),

    path("reports/employees/", views.EmployeeSalesReportView.as_view(), name="reports-employees"),

    path("reports/promotions/", views.PromotionReportView.as_view(), name="reports-promotions"),
    path("reports/promotions/coupons/", views.CouponReportView.as_view(), name="reports-promotions-coupons"),

    path("reports/loyalty/", views.LoyaltyReportView.as_view(), name="reports-loyalty"),
    path("reports/loyalty/tiers/", views.LoyaltyTierReportView.as_view(), name="reports-loyalty-tiers"),

    path("reports/branches/", views.BranchPerformanceView.as_view(), name="reports-branches"),
    path("reports/branches/compare/", views.BranchComparisonView.as_view(), name="reports-branches-compare"),
]
