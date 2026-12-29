import { lazy } from "react";
import { createBrowserRouter, Navigate, type RouteObject } from "react-router-dom";

import { TenantProvider } from "@/app/providers/TenantProvider";
import { AppShell } from "@/components/layout/AppShell";
import { PlatformShell } from "@/components/layout/PlatformShell";
import { PERMISSIONS } from "@/constants/permissions";
import { ForgotPasswordPage } from "@/pages/auth/ForgotPasswordPage";
import { LoginPage } from "@/pages/auth/LoginPage";
import { RegisterPage } from "@/pages/auth/RegisterPage";
import { ResetPasswordPage } from "@/pages/auth/ResetPasswordPage";
import { VerifyEmailPage } from "@/pages/auth/VerifyEmailPage";
import { NotFound } from "@/pages/errors/NotFound";
import { RouteError } from "@/pages/errors/RouteError";

import { ProtectedRoute } from "./ProtectedRoute";
import { RequirePermission } from "./RequirePermission";

/**
 * Every feature page is route-level code-split (spec section 67) --
 * `lazy()` + the router's own `<Suspense>` boundary around `<Outlet>`
 * (see AppShell) means a route change fetches only that page's own
 * chunk, not the whole app. Only the shell itself (AppShell, auth
 * pages, error pages) loads eagerly, since those are needed before any
 * route can render at all.
 */
function page<T extends object>(loader: () => Promise<Record<string, React.ComponentType<T>>>, name: string) {
  return lazy(() => loader().then((m) => ({ default: m[name] as React.ComponentType<T> })));
}

const DashboardPage = page(() => import("@/features/dashboard/DashboardPage"), "DashboardPage");

const ProductsListPage = page(() => import("@/features/products/ProductsListPage"), "ProductsListPage");
const ProductFormPage = page(() => import("@/features/products/ProductFormPage"), "ProductFormPage");
const ProductDetailPage = page(() => import("@/features/products/ProductDetailPage"), "ProductDetailPage");
const AttributesPage = page(() => import("@/features/products/AttributesPage"), "AttributesPage");
const CategoriesPage = page(() => import("@/features/products/CategoriesPage"), "CategoriesPage");
const BrandsPage = page(() => import("@/features/products/BrandsPage"), "BrandsPage");
const UnitsPage = page(() => import("@/features/products/UnitsPage"), "UnitsPage");

const InventoryListPage = page(() => import("@/features/inventory/InventoryListPage"), "InventoryListPage");
const TransfersListPage = page(() => import("@/features/inventory/TransfersListPage"), "TransfersListPage");
const TransferFormPage = page(() => import("@/features/inventory/TransferFormPage"), "TransferFormPage");
const TransferDetailPage = page(() => import("@/features/inventory/TransferDetailPage"), "TransferDetailPage");
const ReceiveStockPage = page(() => import("@/features/inventory/ReceiveStockPage"), "ReceiveStockPage");
const WarehousesListPage = page(() => import("@/features/inventory/WarehousesListPage"), "WarehousesListPage");
const StockCountFormPage = page(() => import("@/features/inventory/StockCountFormPage"), "StockCountFormPage");
const StockCountPage = page(() => import("@/features/inventory/StockCountPage"), "StockCountPage");
const StockCountsListPage = page(() => import("@/features/inventory/StockCountsListPage"), "StockCountsListPage");

const SalesListPage = page(() => import("@/features/sales/SalesListPage"), "SalesListPage");
const SalesOrderFormPage = page(() => import("@/features/sales/SalesOrderFormPage"), "SalesOrderFormPage");
const ChatOrderPage = page(() => import("@/features/sales/ChatOrderPage"), "ChatOrderPage");
const CourierCashPage = page(() => import("@/features/shipping/CourierCashPage"), "CourierCashPage");
const SalesOrderDetailPage = page(() => import("@/features/sales/SalesOrderDetailPage"), "SalesOrderDetailPage");
const FulfillmentDetailPage = page(() => import("@/features/sales/FulfillmentDetailPage"), "FulfillmentDetailPage");
const ReturnsListPage = page(() => import("@/features/sales/ReturnsListPage"), "ReturnsListPage");
const ReturnFormPage = page(() => import("@/features/sales/ReturnFormPage"), "ReturnFormPage");
const ReturnDetailPage = page(() => import("@/features/sales/ReturnDetailPage"), "ReturnDetailPage");

const PaymentsListPage = page(() => import("@/features/payments/PaymentsListPage"), "PaymentsListPage");
const PaymentDetailPage = page(() => import("@/features/payments/PaymentDetailPage"), "PaymentDetailPage");

const POSPage = page(() => import("@/features/pos/POSPage"), "POSPage");

const PurchasesListPage = page(() => import("@/features/purchases/PurchasesListPage"), "PurchasesListPage");
const PurchaseOrderFormPage = page(() => import("@/features/purchases/PurchaseOrderFormPage"), "PurchaseOrderFormPage");
const PurchaseOrderDetailPage = page(() => import("@/features/purchases/PurchaseOrderDetailPage"), "PurchaseOrderDetailPage");
const GoodsReceiptDetailPage = page(() => import("@/features/purchases/GoodsReceiptDetailPage"), "GoodsReceiptDetailPage");

const SupplierFormPage = page(() => import("@/features/suppliers/SupplierFormPage"), "SupplierFormPage");
const SuppliersListPage = page(() => import("@/features/suppliers/SuppliersListPage"), "SuppliersListPage");
const SupplierDetailPage = page(() => import("@/features/suppliers/SupplierDetailPage"), "SupplierDetailPage");

const CustomerFormPage = page(() => import("@/features/customers/CustomerFormPage"), "CustomerFormPage");
const CustomerGroupsPage = page(() => import("@/features/customers/CustomerGroupsPage"), "CustomerGroupsPage");
const CustomersListPage = page(() => import("@/features/customers/CustomersListPage"), "CustomersListPage");
const CustomerDetailPage = page(() => import("@/features/customers/CustomerDetailPage"), "CustomerDetailPage");

const EmployeesListPage = page(() => import("@/features/employees/EmployeesListPage"), "EmployeesListPage");
const EmployeeFormPage = page(() => import("@/features/employees/EmployeeFormPage"), "EmployeeFormPage");
const EmployeeDetailPage = page(() => import("@/features/employees/EmployeeDetailPage"), "EmployeeDetailPage");
const OrganizationPage = page(() => import("@/features/employees/OrganizationPage"), "OrganizationPage");

const ExpensesListPage = page(() => import("@/features/expenses/ExpensesListPage"), "ExpensesListPage");
const ExpenseFormPage = page(() => import("@/features/expenses/ExpenseFormPage"), "ExpenseFormPage");
const ExpenseDetailPage = page(() => import("@/features/expenses/ExpenseDetailPage"), "ExpenseDetailPage");
const ExpenseSettingsPage = page(() => import("@/features/expenses/ExpenseSettingsPage"), "ExpenseSettingsPage");

const AccountingPage = page(() => import("@/features/accounting/AccountingPage"), "AccountingPage");
const JournalEntryFormPage = page(() => import("@/features/accounting/JournalEntryFormPage"), "JournalEntryFormPage");
const JournalEntryDetailPage = page(() => import("@/features/accounting/JournalEntryDetailPage"), "JournalEntryDetailPage");

const ReportsPage = page(() => import("@/features/reports/ReportsPage"), "ReportsPage");

const NotificationsPage = page(() => import("@/features/notifications/NotificationsPage"), "NotificationsPage");
const NotificationPreferencesPage = page(() => import("@/features/notifications/NotificationPreferencesPage"), "NotificationPreferencesPage");
const AlertRulesPage = page(() => import("@/features/notifications/AlertRulesPage"), "AlertRulesPage");

const DocumentsListPage = page(() => import("@/features/documents/DocumentsListPage"), "DocumentsListPage");

const RolesPage = page(() => import("@/features/roles/RolesPage"), "RolesPage");

const PromotionsListPage = page(() => import("@/features/promotions/PromotionsListPage"), "PromotionsListPage");
const PromotionFormPage = page(() => import("@/features/promotions/PromotionFormPage"), "PromotionFormPage");
const PromotionDetailPage = page(() => import("@/features/promotions/PromotionDetailPage"), "PromotionDetailPage");
const LoyaltyPage = page(() => import("@/features/loyalty/LoyaltyPage"), "LoyaltyPage");

const EcommerceStoresPage = page(() => import("@/features/ecommerce/EcommerceStoresPage"), "EcommerceStoresPage");
const EcommerceOrdersPage = page(() => import("@/features/ecommerce/EcommerceOrdersPage"), "EcommerceOrdersPage");
const WebsiteSettingsPage = page(() => import("@/features/ecommerce/WebsiteSettingsPage"), "WebsiteSettingsPage");
const CouriersPage = page(() => import("@/features/shipping/CouriersPage"), "CouriersPage");

// The platform's own pages
const OverviewPage = page(() => import("@/features/platform/OverviewPage"), "OverviewPage");
const ShopsPage = page(() => import("@/features/platform/ShopsPage"), "ShopsPage");
const NewShopPage = page(() => import("@/features/platform/NewShopPage"), "NewShopPage");
const ShopPage = page(() => import("@/features/platform/ShopPage"), "ShopPage");
const CourierMoneyPage = page(() => import("@/features/platform/CourierMoneyPage"), "CourierMoneyPage");

const SettingsLayout = page(() => import("@/features/settings/SettingsLayout"), "SettingsLayout");
const SettingsOverviewPage = page(() => import("@/features/settings/SettingsOverviewPage"), "SettingsOverviewPage");
const BranchesPage = page(() => import("@/features/settings/BranchesPage"), "BranchesPage");
const BusinessSettingsPage = page(() => import("@/features/settings/BusinessSettingsPage"), "BusinessSettingsPage");
const SalesSettingsPage = page(() => import("@/features/settings/SalesSettingsPage"), "SalesSettingsPage");
const PurchaseSettingsPage = page(() => import("@/features/settings/PurchaseSettingsPage"), "PurchaseSettingsPage");
const POSSettingsPage = page(() => import("@/features/settings/POSSettingsPage"), "POSSettingsPage");
const TaxSettingsPage = page(() => import("@/features/settings/TaxSettingsPage"), "TaxSettingsPage");
const DocumentSettingsPage = page(() => import("@/features/settings/DocumentSettingsPage"), "DocumentSettingsPage");
const NumberingPage = page(() => import("@/features/settings/NumberingPage"), "NumberingPage");
const EcommerceSettingsPage = page(() => import("@/features/settings/EcommerceSettingsPage"), "EcommerceSettingsPage");
const PreferencesPage = page(() => import("@/features/settings/PreferencesPage"), "PreferencesPage");

const P = PERMISSIONS;

/** A page that breaks leaves the menu standing, so there is always a way on. */
const inside = (pages: RouteObject[]): RouteObject[] => [{ errorElement: <RouteError inside />, children: pages }];

export const router = createBrowserRouter([
  { path: "/login", element: <LoginPage />, errorElement: <RouteError /> },
  { path: "/register", element: <RegisterPage />, errorElement: <RouteError /> },
  { path: "/verify-email", element: <VerifyEmailPage />, errorElement: <RouteError /> },
  { path: "/forgot-password", element: <ForgotPasswordPage />, errorElement: <RouteError /> },
  { path: "/reset-password", element: <ResetPasswordPage />, errorElement: <RouteError /> },
  { path: "/", element: <LoginPage /> },

  // Whoever runs the platform: all shops from outside. No shop is open here.
  {
    path: "/platform",
    element: (
      <ProtectedRoute>
        <PlatformShell />
      </ProtectedRoute>
    ),
    errorElement: <RouteError />,
    children: inside([
      { index: true, element: <OverviewPage /> },
      { path: "shops", element: <ShopsPage /> },
      { path: "shops/new", element: <NewShopPage /> },
      { path: "shops/:id", element: <ShopPage /> },
      { path: "courier-money", element: <CourierMoneyPage /> },
      { path: "*", element: <NotFound /> },
    ]),
  },

  // One shop, for the people who work in it.
  {
    path: "/app",
    element: (
      <ProtectedRoute>
        <TenantProvider>
          <AppShell />
        </TenantProvider>
      </ProtectedRoute>
    ),
    errorElement: <RouteError />,
    children: inside([
      { index: true, element: <DashboardPage /> },
      { path: "dashboard", element: <DashboardPage /> },

      // Products
      { path: "products", element: <RequirePermission code={P.product.view}><ProductsListPage /></RequirePermission> },
      { path: "products/new", element: <RequirePermission code={P.product.create}><ProductFormPage /></RequirePermission> },
      { path: "products/attributes", element: <RequirePermission code={P.attribute.view}><AttributesPage /></RequirePermission> },
      { path: "products/categories", element: <RequirePermission code={P.category.view}><CategoriesPage /></RequirePermission> },
      { path: "products/brands", element: <RequirePermission code={P.brand.view}><BrandsPage /></RequirePermission> },
      { path: "products/units", element: <RequirePermission code={P.unit.view}><UnitsPage /></RequirePermission> },
      { path: "products/:id", element: <RequirePermission code={P.product.view}><ProductDetailPage /></RequirePermission> },
      { path: "products/:id/edit", element: <RequirePermission code={P.product.update}><ProductFormPage /></RequirePermission> },

      // Inventory
      { path: "inventory", element: <RequirePermission code={P.inventoryStock.view}><InventoryListPage /></RequirePermission> },
      { path: "inventory/receive", element: <RequirePermission code={P.inventoryStock.receive}><ReceiveStockPage /></RequirePermission> },
      { path: "inventory/transfers", element: <RequirePermission code={P.inventoryTransfer.view}><TransfersListPage /></RequirePermission> },
      { path: "inventory/transfers/new", element: <RequirePermission code={P.inventoryTransfer.create}><TransferFormPage /></RequirePermission> },
      { path: "inventory/transfers/:id", element: <RequirePermission code={P.inventoryTransfer.view}><TransferDetailPage /></RequirePermission> },
      { path: "inventory/counts", element: <RequirePermission code={P.inventoryCount.view}><StockCountsListPage /></RequirePermission> },
      { path: "inventory/counts/new", element: <RequirePermission code={P.inventoryCount.create}><StockCountFormPage /></RequirePermission> },
      { path: "inventory/counts/:id", element: <RequirePermission code={P.inventoryCount.view}><StockCountPage /></RequirePermission> },
      { path: "inventory/warehouses", element: <RequirePermission code={P.warehouse.view}><WarehousesListPage /></RequirePermission> },

      // Sales
      { path: "sales", element: <RequirePermission code={P.order.view}><SalesListPage /></RequirePermission> },
      { path: "sales/new", element: <RequirePermission code={P.order.create}><SalesOrderFormPage /></RequirePermission> },
      { path: "sales/chat", element: <RequirePermission code={P.order.create}><ChatOrderPage /></RequirePermission> },
      { path: "sales/returns", element: <RequirePermission code={P.returnRecord.view}><ReturnsListPage /></RequirePermission> },
      { path: "sales/returns/new", element: <RequirePermission code={P.returnRecord.create}><ReturnFormPage /></RequirePermission> },
      { path: "sales/returns/:id", element: <RequirePermission code={P.returnRecord.view}><ReturnDetailPage /></RequirePermission> },
      { path: "sales/fulfillments/:id", element: <RequirePermission code={P.fulfillment.view}><FulfillmentDetailPage /></RequirePermission> },
      { path: "sales/:id", element: <RequirePermission code={P.order.view}><SalesOrderDetailPage /></RequirePermission> },

      // Payments
      { path: "payments", element: <RequirePermission code={P.payment.view}><PaymentsListPage /></RequirePermission> },
      { path: "payments/:id", element: <RequirePermission code={P.payment.view}><PaymentDetailPage /></RequirePermission> },

      // POS
      { path: "pos", element: <RequirePermission code={P.posSale.create}><POSPage /></RequirePermission> },

      // Purchases
      { path: "purchases", element: <RequirePermission code={P.purchaseOrder.view}><PurchasesListPage /></RequirePermission> },
      { path: "purchases/new", element: <RequirePermission code={P.purchaseOrder.create}><PurchaseOrderFormPage /></RequirePermission> },
      { path: "purchases/receipts/:id", element: <RequirePermission code={P.goodsReceipt.view}><GoodsReceiptDetailPage /></RequirePermission> },
      { path: "purchases/:id", element: <RequirePermission code={P.purchaseOrder.view}><PurchaseOrderDetailPage /></RequirePermission> },

      // Contacts
      { path: "customers", element: <RequirePermission code={P.customer.view}><CustomersListPage /></RequirePermission> },
      { path: "customers/new", element: <RequirePermission code={P.customer.create}><CustomerFormPage /></RequirePermission> },
      { path: "customers/groups", element: <RequirePermission code={P.customerGroup.view}><CustomerGroupsPage /></RequirePermission> },
      { path: "customers/:id/edit", element: <RequirePermission code={P.customer.update}><CustomerFormPage /></RequirePermission> },
      { path: "customers/:id", element: <RequirePermission code={P.customer.view}><CustomerDetailPage /></RequirePermission> },
      { path: "suppliers", element: <RequirePermission code={P.supplier.view}><SuppliersListPage /></RequirePermission> },
      { path: "suppliers/new", element: <RequirePermission code={P.supplier.create}><SupplierFormPage /></RequirePermission> },
      { path: "suppliers/:id/edit", element: <RequirePermission code={P.supplier.update}><SupplierFormPage /></RequirePermission> },
      { path: "suppliers/:id", element: <RequirePermission code={P.supplier.view}><SupplierDetailPage /></RequirePermission> },

      // Operations
      { path: "employees", element: <RequirePermission code={P.employee.view}><EmployeesListPage /></RequirePermission> },
      { path: "employees/new", element: <RequirePermission code={P.employee.create}><EmployeeFormPage /></RequirePermission> },
      { path: "employees/organization", element: <RequirePermission code={P.department.view}><OrganizationPage /></RequirePermission> },
      { path: "employees/:id/edit", element: <RequirePermission code={P.employee.update}><EmployeeFormPage /></RequirePermission> },
      { path: "employees/:id", element: <RequirePermission code={P.employee.view}><EmployeeDetailPage /></RequirePermission> },
      { path: "expenses", element: <RequirePermission code={P.expense.view}><ExpensesListPage /></RequirePermission> },
      { path: "expenses/new", element: <RequirePermission code={P.expense.create}><ExpenseFormPage /></RequirePermission> },
      { path: "expenses/settings", element: <RequirePermission code={P.expenseCategory.view}><ExpenseSettingsPage /></RequirePermission> },
      { path: "expenses/:id/edit", element: <RequirePermission code={P.expense.update}><ExpenseFormPage /></RequirePermission> },
      { path: "expenses/:id", element: <RequirePermission code={P.expense.view}><ExpenseDetailPage /></RequirePermission> },

      // Accounting / Reports / Notifications / Documents
      { path: "accounting", element: <RequirePermission code={[P.accountingAccount.view, P.accountingJournal.view, P.accountingReport.trialBalance]}><AccountingPage /></RequirePermission> },
      { path: "accounting/journals/new", element: <RequirePermission code={P.accountingJournal.create}><JournalEntryFormPage /></RequirePermission> },
      { path: "accounting/journals/:id", element: <RequirePermission code={P.accountingJournal.view}><JournalEntryDetailPage /></RequirePermission> },
      { path: "reports", element: <RequirePermission code={P.reportsDashboard.view}><ReportsPage /></RequirePermission> },
      { path: "notifications", element: <NotificationsPage /> },
      { path: "notifications/preferences", element: <NotificationPreferencesPage /> },
      { path: "notifications/rules", element: <RequirePermission code={P.notificationRule.view}><AlertRulesPage /></RequirePermission> },
      { path: "documents", element: <RequirePermission code={P.document.view}><DocumentsListPage /></RequirePermission> },

      // Roles & Team
      { path: "roles", element: <RequirePermission code={[P.role.view, P.membership.view]}><RolesPage /></RequirePermission> },

      // Promotions & Loyalty
      { path: "promotions", element: <RequirePermission code={P.promotion.view}><PromotionsListPage /></RequirePermission> },
      { path: "promotions/new", element: <RequirePermission code={P.promotion.create}><PromotionFormPage /></RequirePermission> },
      { path: "promotions/:id", element: <RequirePermission code={P.promotion.view}><PromotionDetailPage /></RequirePermission> },
      { path: "loyalty", element: <RequirePermission code={P.loyaltyAccount.view}><LoyaltyPage /></RequirePermission> },

      // E-commerce
      { path: "ecommerce/stores", element: <RequirePermission code={P.store.view}><EcommerceStoresPage /></RequirePermission> },
      { path: "ecommerce/orders", element: <RequirePermission code={P.order.view}><EcommerceOrdersPage /></RequirePermission> },
      { path: "ecommerce/website", element: <RequirePermission code={P.setting.view}><WebsiteSettingsPage /></RequirePermission> },
      { path: "ecommerce/couriers", element: <RequirePermission code={P.order.view}><CouriersPage /></RequirePermission> },
      { path: "ecommerce/cash", element: <RequirePermission code={P.payment.view}><CourierCashPage /></RequirePermission> },
      { path: "shops", element: <Navigate to="/platform/shops" replace /> },

      // Settings
      {
        path: "settings",
        element: <RequirePermission code={P.setting.view}><SettingsLayout /></RequirePermission>,
        children: [
          { index: true, element: <SettingsOverviewPage /> },
          { path: "business", element: <BusinessSettingsPage /> },
          { path: "branches", element: <RequirePermission code={P.branch.view}><BranchesPage /></RequirePermission> },
          { path: "sales", element: <SalesSettingsPage /> },
          { path: "purchase", element: <PurchaseSettingsPage /> },
          { path: "pos", element: <POSSettingsPage /> },
          { path: "tax", element: <TaxSettingsPage /> },
          { path: "documents", element: <DocumentSettingsPage /> },
          { path: "numbering", element: <RequirePermission code={P.setting.manage}><NumberingPage /></RequirePermission> },
          { path: "ecommerce", element: <RequirePermission code={P.store.view}><EcommerceSettingsPage /></RequirePermission> },
          { path: "preferences", element: <PreferencesPage /> },
        ],
      },

      { path: "*", element: <NotFound /> },
    ]),
  },

  { path: "*", element: <NotFound /> },
]);
