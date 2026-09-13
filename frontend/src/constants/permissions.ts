/**
 * The real RBAC permission catalog, transcribed from
 * apps/roles/management/commands/seed_rbac.py (Phase 04, extended by
 * every phase since). This file NEVER invents a code -- it exists only
 * so `can("products.product.create")` is a typo-checked string instead
 * of a bare literal scattered across every feature module.
 *
 * If the backend catalog changes, update this file to match -- it is a
 * mirror, never the source of truth. The source of truth is always the
 * `permissions` array the backend actually returns from
 * GET /tenants/current/ (see permissions/PermissionsContext.tsx); an
 * unrecognized code here simply never matches anything and the guarded
 * UI stays hidden, which is the safe failure direction.
 */
export const PERMISSIONS = {
  tenant: { view: "tenants.tenant.view", update: "tenants.tenant.update" },
  membership: { view: "tenants.membership.view" },
  role: {
    view: "roles.role.view",
    create: "roles.role.create",
    update: "roles.role.update",
    delete: "roles.role.delete",
  },
  assignment: { manage: "roles.assignment.manage" },
  business: { view: "business.business.view", create: "business.business.create", update: "business.business.update" },
  branch: {
    view: "branches.branch.view",
    create: "branches.branch.create",
    update: "branches.branch.update",
    delete: "branches.branch.delete",
  },
  warehouse: {
    view: "warehouses.warehouse.view",
    create: "warehouses.warehouse.create",
    update: "warehouses.warehouse.update",
    delete: "warehouses.warehouse.delete",
  },
  product: {
    view: "products.product.view",
    create: "products.product.create",
    update: "products.product.update",
    delete: "products.product.delete",
    archive: "products.product.archive",
    activate: "products.product.activate",
    export: "products.product.export",
    import: "products.product.import",
  },
  productCost: { view: "products.product_cost.view" },
  category: {
    view: "products.category.view",
    create: "products.category.create",
    update: "products.category.update",
    delete: "products.category.delete",
  },
  brand: {
    view: "products.brand.view",
    create: "products.brand.create",
    update: "products.brand.update",
    delete: "products.brand.delete",
  },
  unit: {
    view: "products.unit.view",
    create: "products.unit.create",
    update: "products.unit.update",
    delete: "products.unit.delete",
  },
  variant: { view: "products.variant.view", create: "products.variant.create", update: "products.variant.update", delete: "products.variant.delete" },
  inventoryStock: { view: "inventory.stock.view", adjust: "inventory.stock.adjust", receive: "inventory.stock.receive", export: "inventory.stock.export" },
  inventoryTransfer: { view: "inventory.transfer.view", create: "inventory.transfer.create", approve: "inventory.transfer.approve" },
  inventoryCount: { view: "inventory.count.view", create: "inventory.count.create" },
  inventorySettings: { manage: "inventory.settings.manage" },
  supplier: { view: "suppliers.supplier.view", create: "suppliers.supplier.create", update: "suppliers.supplier.update", delete: "suppliers.supplier.delete" },
  purchaseOrder: { view: "purchasing.purchase_order.view", create: "purchasing.purchase_order.create", update: "purchasing.purchase_order.update" },
  customer: { view: "customers.customer.view", create: "customers.customer.create", update: "customers.customer.update", delete: "customers.customer.delete" },
  order: { view: "sales.order.view", create: "sales.order.create", update: "sales.order.update" },
  posSale: { view: "pos.sale.view", create: "pos.sale.create" },
  posSession: { view: "pos.session.view", manage: "pos.session.manage" },
  payment: { view: "payments.payment.view", create: "payments.payment.create" },
  returnRecord: { view: "returns.return.view", create: "returns.return.create" },
  expense: { view: "expenses.expense.view", create: "expenses.expense.create", update: "expenses.expense.update", delete: "expenses.expense.delete" },
  employee: { view: "employees.employee.view", create: "employees.employee.create", update: "employees.employee.update" },
  accountingAccount: { view: "accounting.account.view" },
  accountingJournal: { view: "accounting.journal.view" },
  accountingReport: { view: "accounting.report.view" },
  reportsDashboard: { view: "reports.dashboard.view" },
  reportsAdvanced: { view: "reports.advanced.view" },
  reportsSales: { view: "reports.sales.view" },
  reportsInventory: { view: "reports.inventory.view" },
  reportsFinancial: { view: "reports.financial.view" },
  notification: { view: "notifications.notification.view" },
  document: { view: "documents.document.view", download: "documents.document.download" },
  setting: { view: "settings.setting.view", update: "settings.setting.update", manage: "settings.setting.manage" },
  store: { view: "settings.store.view", create: "settings.store.create", update: "settings.store.update", delete: "settings.store.delete" },
  storeCredential: { view: "settings.store_credential.view", create: "settings.store_credential.create", manage: "settings.store_credential.manage" },
  promotion: { view: "promotions.promotion.view", create: "promotions.promotion.create" },
  loyaltyAccount: { view: "loyalty.account.view" },
} as const;

/** The 8 system roles seeded by seed_rbac.py -- for display/labeling only. */
export const SYSTEM_ROLES = [
  "SUPER_ADMIN",
  "STORE_OWNER",
  "STORE_MANAGER",
  "SALES_MANAGER",
  "INVENTORY_MANAGER",
  "ACCOUNTANT",
  "CASHIER",
  "EMPLOYEE",
] as const;
