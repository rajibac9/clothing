import {
  BadgePercent,
  BarChart3,
  Boxes,
  Calculator,
  FileText,
  Globe,
  LayoutDashboard,
  Package,
  Receipt,
  Settings,
  ShieldCheck,
  ShoppingCart,
  Store,
  Truck,
  Users,
  Wallet,
  type LucideIcon,
} from "lucide-react";

import { PERMISSIONS } from "@/constants/permissions";

export interface NavItem {
  label: string;
  to: string;
  permission?: string | string[];
}

export interface NavSection {
  label: string | null;
  icon: LucideIcon;
  to?: string;
  permission?: string | string[];
  /** Only for whoever runs the platform, never for a shop's own staff. */
  platformOnly?: boolean;
  items?: NavItem[];
}

/**
 * Single source of truth for the sidebar (spec section 7). Every entry's
 * `permission` is a real code from constants/permissions.ts -- a section
 * or item with none listed is visible to any tenant member (e.g.
 * Dashboard, POS). `<Sidebar>` filters this tree through `useCan()`
 * rather than each page deciding its own visibility independently.
 */
export const NAVIGATION: NavSection[] = [
  { label: null, icon: LayoutDashboard, to: "/app/dashboard" },
  { label: "All Shops", icon: Store, to: "/app/shops", platformOnly: true },
  {
    label: "Catalog",
    icon: Package,
    permission: PERMISSIONS.product.view,
    items: [
      { label: "Products", to: "/app/products" },
      { label: "Attributes (Size & Color)", to: "/app/products/attributes", permission: PERMISSIONS.attribute.view },
      { label: "Categories", to: "/app/products/categories", permission: PERMISSIONS.category.view },
      { label: "Brands", to: "/app/products/brands", permission: PERMISSIONS.brand.view },
      { label: "Units", to: "/app/products/units", permission: PERMISSIONS.unit.view },
    ],
  },
  {
    label: "Inventory",
    icon: Boxes,
    permission: PERMISSIONS.inventoryStock.view,
    items: [
      { label: "Stock", to: "/app/inventory" },
      { label: "Transfers", to: "/app/inventory/transfers", permission: PERMISSIONS.inventoryTransfer.view },
      { label: "Stock Counts", to: "/app/inventory/counts", permission: PERMISSIONS.inventoryCount.view },
      { label: "Warehouses", to: "/app/inventory/warehouses", permission: PERMISSIONS.warehouse.view },
    ],
  },
  {
    label: "Sales",
    icon: Receipt,
    permission: PERMISSIONS.order.view,
    items: [
      { label: "Orders", to: "/app/sales" },
      { label: "Payments", to: "/app/payments", permission: PERMISSIONS.payment.view },
      { label: "Returns", to: "/app/sales/returns", permission: PERMISSIONS.returnRecord.view },
    ],
  },
  { label: "POS", icon: ShoppingCart, to: "/app/pos", permission: PERMISSIONS.posSale.create },
  {
    label: "Purchases",
    icon: Truck,
    permission: PERMISSIONS.purchaseOrder.view,
    items: [{ label: "Purchase Orders", to: "/app/purchases" }],
  },
  {
    label: "Contacts",
    icon: Users,
    items: [
      { label: "Customers", to: "/app/customers", permission: PERMISSIONS.customer.view },
      { label: "Suppliers", to: "/app/suppliers", permission: PERMISSIONS.supplier.view },
    ],
  },
  {
    label: "Operations",
    icon: Wallet,
    items: [
      { label: "Employees", to: "/app/employees", permission: PERMISSIONS.employee.view },
      { label: "Expenses", to: "/app/expenses", permission: PERMISSIONS.expense.view },
    ],
  },
  {
    label: "Accounting",
    icon: Calculator,
    to: "/app/accounting",
    permission: [PERMISSIONS.accountingAccount.view, PERMISSIONS.accountingJournal.view, PERMISSIONS.accountingReport.trialBalance],
  },
  { label: "Reports", icon: BarChart3, to: "/app/reports", permission: PERMISSIONS.reportsDashboard.view },
  {
    label: "Promotions & Loyalty",
    icon: BadgePercent,
    items: [
      { label: "Promotions", to: "/app/promotions", permission: PERMISSIONS.promotion.view },
      { label: "Loyalty", to: "/app/loyalty", permission: PERMISSIONS.loyaltyAccount.view },
    ],
  },
  {
    label: "E-commerce",
    icon: Globe,
    items: [
      { label: "Orders", to: "/app/ecommerce/orders", permission: PERMISSIONS.order.view },
      { label: "Website", to: "/app/ecommerce/website", permission: PERMISSIONS.setting.view },
      { label: "Couriers", to: "/app/ecommerce/couriers", permission: PERMISSIONS.order.view },
      { label: "Stores", to: "/app/ecommerce/stores", permission: PERMISSIONS.store.view },
    ],
  },
  { label: "Documents", icon: FileText, to: "/app/documents", permission: PERMISSIONS.document.view },
  { label: "Roles & Team", icon: ShieldCheck, to: "/app/roles", permission: [PERMISSIONS.role.view, PERMISSIONS.membership.view] },
  { label: "Settings", icon: Settings, to: "/app/settings", permission: PERMISSIONS.setting.view },
];
