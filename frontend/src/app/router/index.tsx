import { createBrowserRouter } from "react-router-dom";

import { AppShell } from "@/components/layout/AppShell";
import { PERMISSIONS } from "@/constants/permissions";
import { ForgotPasswordPage } from "@/pages/auth/ForgotPasswordPage";
import { LoginPage } from "@/pages/auth/LoginPage";
import { ResetPasswordPage } from "@/pages/auth/ResetPasswordPage";
import { NotFound } from "@/pages/errors/NotFound";
import { RouteError } from "@/pages/errors/RouteError";

import { DashboardPage } from "@/features/dashboard/DashboardPage";
import { ProductsListPage } from "@/features/products/ProductsListPage";
import { ProductFormPage } from "@/features/products/ProductFormPage";
import { ProductDetailPage } from "@/features/products/ProductDetailPage";
import { CategoriesPage } from "@/features/products/CategoriesPage";
import { BrandsPage } from "@/features/products/BrandsPage";
import { UnitsPage } from "@/features/products/UnitsPage";
import { InventoryListPage } from "@/features/inventory/InventoryListPage";
import { TransfersListPage } from "@/features/inventory/TransfersListPage";
import { TransferFormPage } from "@/features/inventory/TransferFormPage";
import { TransferDetailPage } from "@/features/inventory/TransferDetailPage";
import { ReceiveStockPage } from "@/features/inventory/ReceiveStockPage";
import { WarehousesListPage } from "@/features/inventory/WarehousesListPage";
import { StockCountsListPage } from "@/features/inventory/StockCountsListPage";
import { SalesListPage } from "@/features/sales/SalesListPage";
import { SalesOrderFormPage } from "@/features/sales/SalesOrderFormPage";
import { SalesOrderDetailPage } from "@/features/sales/SalesOrderDetailPage";
import { FulfillmentDetailPage } from "@/features/sales/FulfillmentDetailPage";
import { ReturnsListPage } from "@/features/sales/ReturnsListPage";
import { ReturnFormPage } from "@/features/sales/ReturnFormPage";
import { ReturnDetailPage } from "@/features/sales/ReturnDetailPage";
import { PaymentsListPage } from "@/features/payments/PaymentsListPage";
import { PaymentDetailPage } from "@/features/payments/PaymentDetailPage";
import { POSPage } from "@/features/pos/POSPage";
import { PurchasesListPage } from "@/features/purchases/PurchasesListPage";
import { PurchaseOrderFormPage } from "@/features/purchases/PurchaseOrderFormPage";
import { PurchaseOrderDetailPage } from "@/features/purchases/PurchaseOrderDetailPage";
import { GoodsReceiptDetailPage } from "@/features/purchases/GoodsReceiptDetailPage";
import { SupplierFormPage } from "@/features/suppliers/SupplierFormPage";
import { CustomerFormPage } from "@/features/customers/CustomerFormPage";
import { CustomerGroupsPage } from "@/features/customers/CustomerGroupsPage";
import { CustomersListPage } from "@/features/customers/CustomersListPage";
import { CustomerDetailPage } from "@/features/customers/CustomerDetailPage";
import { SuppliersListPage } from "@/features/suppliers/SuppliersListPage";
import { SupplierDetailPage } from "@/features/suppliers/SupplierDetailPage";
import { EmployeesListPage } from "@/features/employees/EmployeesListPage";
import { EmployeeFormPage } from "@/features/employees/EmployeeFormPage";
import { EmployeeDetailPage } from "@/features/employees/EmployeeDetailPage";
import { OrganizationPage } from "@/features/employees/OrganizationPage";
import { ExpensesListPage } from "@/features/expenses/ExpensesListPage";
import { ExpenseFormPage } from "@/features/expenses/ExpenseFormPage";
import { ExpenseDetailPage } from "@/features/expenses/ExpenseDetailPage";
import { ExpenseSettingsPage } from "@/features/expenses/ExpenseSettingsPage";
import { AccountingPage } from "@/features/accounting/AccountingPage";
import { JournalEntryFormPage } from "@/features/accounting/JournalEntryFormPage";
import { JournalEntryDetailPage } from "@/features/accounting/JournalEntryDetailPage";
import { ReportsPage } from "@/features/reports/ReportsPage";
import { NotificationsPage } from "@/features/notifications/NotificationsPage";
import { NotificationPreferencesPage } from "@/features/notifications/NotificationPreferencesPage";
import { AlertRulesPage } from "@/features/notifications/AlertRulesPage";
import { DocumentsListPage } from "@/features/documents/DocumentsListPage";
import { PromotionsListPage } from "@/features/promotions/PromotionsListPage";
import { PromotionFormPage } from "@/features/promotions/PromotionFormPage";
import { PromotionDetailPage } from "@/features/promotions/PromotionDetailPage";
import { LoyaltyPage } from "@/features/loyalty/LoyaltyPage";
import { EcommerceStoresPage } from "@/features/ecommerce/EcommerceStoresPage";
import { EcommerceOrdersPage } from "@/features/ecommerce/EcommerceOrdersPage";
import { SettingsLayout } from "@/features/settings/SettingsLayout";
import { SettingsOverviewPage } from "@/features/settings/SettingsOverviewPage";
import { BusinessSettingsPage } from "@/features/settings/BusinessSettingsPage";
import { SalesSettingsPage } from "@/features/settings/SalesSettingsPage";
import { PurchaseSettingsPage } from "@/features/settings/PurchaseSettingsPage";
import { POSSettingsPage } from "@/features/settings/POSSettingsPage";
import { TaxSettingsPage } from "@/features/settings/TaxSettingsPage";
import { DocumentSettingsPage } from "@/features/settings/DocumentSettingsPage";
import { NumberingPage } from "@/features/settings/NumberingPage";
import { EcommerceSettingsPage } from "@/features/settings/EcommerceSettingsPage";
import { PreferencesPage } from "@/features/settings/PreferencesPage";

import { ProtectedRoute } from "./ProtectedRoute";
import { RequirePermission } from "./RequirePermission";

const P = PERMISSIONS;

export const router = createBrowserRouter([
  { path: "/login", element: <LoginPage />, errorElement: <RouteError /> },
  { path: "/forgot-password", element: <ForgotPasswordPage />, errorElement: <RouteError /> },
  { path: "/reset-password", element: <ResetPasswordPage />, errorElement: <RouteError /> },
  { path: "/", element: <LoginPage /> },

  {
    path: "/app",
    element: (
      <ProtectedRoute>
        <AppShell />
      </ProtectedRoute>
    ),
    errorElement: <RouteError />,
    children: [
      { index: true, element: <DashboardPage /> },
      { path: "dashboard", element: <DashboardPage /> },

      // Products
      { path: "products", element: <RequirePermission code={P.product.view}><ProductsListPage /></RequirePermission> },
      { path: "products/new", element: <RequirePermission code={P.product.create}><ProductFormPage /></RequirePermission> },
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
      { path: "inventory/warehouses", element: <RequirePermission code={P.warehouse.view}><WarehousesListPage /></RequirePermission> },

      // Sales
      { path: "sales", element: <RequirePermission code={P.order.view}><SalesListPage /></RequirePermission> },
      { path: "sales/new", element: <RequirePermission code={P.order.create}><SalesOrderFormPage /></RequirePermission> },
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

      // Promotions & Loyalty
      { path: "promotions", element: <RequirePermission code={P.promotion.view}><PromotionsListPage /></RequirePermission> },
      { path: "promotions/new", element: <RequirePermission code={P.promotion.create}><PromotionFormPage /></RequirePermission> },
      { path: "promotions/:id", element: <RequirePermission code={P.promotion.view}><PromotionDetailPage /></RequirePermission> },
      { path: "loyalty", element: <RequirePermission code={P.loyaltyAccount.view}><LoyaltyPage /></RequirePermission> },

      // E-commerce
      { path: "ecommerce/stores", element: <RequirePermission code={P.store.view}><EcommerceStoresPage /></RequirePermission> },
      { path: "ecommerce/orders", element: <RequirePermission code={P.store.view}><EcommerceOrdersPage /></RequirePermission> },

      // Settings
      {
        path: "settings",
        element: <RequirePermission code={P.setting.view}><SettingsLayout /></RequirePermission>,
        children: [
          { index: true, element: <SettingsOverviewPage /> },
          { path: "business", element: <BusinessSettingsPage /> },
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
    ],
  },

  { path: "*", element: <NotFound /> },
]);
