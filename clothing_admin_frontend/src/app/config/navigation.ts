import {
  BarChart3,
  Bike,
  Boxes,
  FileText,
  Banknote,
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
  /** Shows how many website orders wait for a call. */
  counted?: boolean;
}

export interface NavSection {
  label: string;
  icon: LucideIcon;
  to?: string;
  permission?: string | string[];
  items?: NavItem[];
}

/**
 * The menu, and the pages the search box can open: one list for both. It is
 * grouped by the job somebody sits down to do, most frequent first. An entry
 * without a `permission` is for everybody in the shop.
 */
export const NAVIGATION: NavSection[] = [
  { label: "Dashboard", icon: LayoutDashboard, to: "/app/dashboard" },
  {
    label: "Sell",
    icon: Receipt,
    items: [
      { label: "Website orders", to: "/app/ecommerce/orders", permission: PERMISSIONS.order.view, counted: true },
      { label: "Orders", to: "/app/sales", permission: PERMISSIONS.order.view },
      { label: "Chat order", to: "/app/sales/chat", permission: PERMISSIONS.order.create },
      { label: "Payments", to: "/app/payments", permission: PERMISSIONS.payment.view },
      { label: "Returns", to: "/app/sales/returns", permission: PERMISSIONS.returnRecord.view },
    ],
  },
  { label: "Point of sale", icon: ShoppingCart, to: "/app/pos", permission: PERMISSIONS.posSale.create },
  {
    label: "Delivery",
    icon: Bike,
    items: [
      { label: "Courier cash", to: "/app/ecommerce/cash", permission: PERMISSIONS.payment.view },
      { label: "Couriers", to: "/app/ecommerce/couriers", permission: PERMISSIONS.order.view },
    ],
  },
  {
    label: "Catalog",
    icon: Package,
    permission: PERMISSIONS.product.view,
    items: [
      { label: "Products", to: "/app/products" },
      { label: "Categories", to: "/app/products/categories", permission: PERMISSIONS.category.view },
      { label: "Brands", to: "/app/products/brands", permission: PERMISSIONS.brand.view },
      { label: "Sizes and colors", to: "/app/products/attributes", permission: PERMISSIONS.attribute.view },
      { label: "Units", to: "/app/products/units", permission: PERMISSIONS.unit.view },
    ],
  },
  {
    label: "Stock",
    icon: Boxes,
    permission: PERMISSIONS.inventoryStock.view,
    items: [
      { label: "In stock", to: "/app/inventory" },
      { label: "Transfers", to: "/app/inventory/transfers", permission: PERMISSIONS.inventoryTransfer.view },
      { label: "Stock counts", to: "/app/inventory/counts", permission: PERMISSIONS.inventoryCount.view },
      { label: "Warehouses", to: "/app/inventory/warehouses", permission: PERMISSIONS.warehouse.view },
    ],
  },
  {
    label: "Buying",
    icon: Truck,
    items: [
      { label: "Purchases", to: "/app/purchases", permission: PERMISSIONS.purchaseOrder.view },
      { label: "Suppliers", to: "/app/suppliers", permission: PERMISSIONS.supplier.view },
    ],
  },
  {
    label: "Customers",
    icon: Users,
    items: [
      { label: "All customers", to: "/app/customers", permission: PERMISSIONS.customer.view },
      { label: "Promotions", to: "/app/promotions", permission: PERMISSIONS.promotion.view },
      { label: "Loyalty", to: "/app/loyalty", permission: PERMISSIONS.loyaltyAccount.view },
    ],
  },
  {
    label: "Money",
    icon: Wallet,
    items: [
      { label: "Expenses", to: "/app/expenses", permission: PERMISSIONS.expense.view },
      {
        label: "Accounting",
        to: "/app/accounting",
        permission: [PERMISSIONS.accountingAccount.view, PERMISSIONS.accountingJournal.view, PERMISSIONS.accountingReport.trialBalance],
      },
    ],
  },
  { label: "Reports", icon: BarChart3, to: "/app/reports", permission: PERMISSIONS.reportsDashboard.view },
  {
    label: "Online store",
    icon: Globe,
    items: [
      { label: "Website", to: "/app/ecommerce/website", permission: PERMISSIONS.setting.view },
      { label: "Stores", to: "/app/ecommerce/stores", permission: PERMISSIONS.store.view },
    ],
  },
  {
    label: "Team",
    icon: ShieldCheck,
    items: [
      { label: "Employees", to: "/app/employees", permission: PERMISSIONS.employee.view },
      { label: "Team and roles", to: "/app/roles", permission: [PERMISSIONS.role.view, PERMISSIONS.membership.view] },
    ],
  },
  { label: "Documents", icon: FileText, to: "/app/documents", permission: PERMISSIONS.document.view },
  { label: "Settings", icon: Settings, to: "/app/settings", permission: PERMISSIONS.setting.view },
];

/** The menu of whoever runs the platform: the shops from outside. */
export const PLATFORM_NAVIGATION: NavSection[] = [
  { label: "Overview", icon: LayoutDashboard, to: "/platform" },
  { label: "Shops", icon: Store, to: "/platform/shops" },
  { label: "Courier money", icon: Banknote, to: "/platform/courier-money" },
];

type May = { can: (code: string) => boolean; canAny: (codes: string[]) => boolean };

/** What this person may open. An emptied group goes away with its items. */
export function visibleNavigation({ can, canAny }: May): NavSection[] {
  const allowed = (permission?: string | string[]) => !permission || (Array.isArray(permission) ? canAny(permission) : can(permission));
  return NAVIGATION.filter((s) => allowed(s.permission))
    .map((s) => (s.items ? { ...s, items: s.items.filter((i) => allowed(i.permission)) } : s))
    .filter((s) => !s.items || s.items.length > 0);
}

/** The menu address a page belongs to: the longest one it starts with, so that
 * In stock is not lit as well while Transfers is open. */
export function activeAddress(sections: NavSection[], pathname: string): string | null {
  const path = pathname === "/app" || pathname === "/app/" ? "/app/dashboard" : pathname;
  // Every page of the platform starts with the address of its first one.
  const holds = (to: string) => path === to || (to !== "/platform" && path.startsWith(`${to}/`));
  return sections
    .flatMap((s) => (s.items ? s.items.map((i) => i.to) : [s.to!]))
    .filter(holds)
    .reduce<string | null>((best, to) => (!best || to.length > best.length ? to : best), null);
}

/** The icon of the menu group a page belongs to: an empty list wears it too. */
export function sectionIcon(pathname: string): LucideIcon | undefined {
  const sections = pathname.startsWith("/platform") ? PLATFORM_NAVIGATION : NAVIGATION;
  const to = activeAddress(sections, pathname);
  return sections.find((s) => s.to === to || s.items?.some((i) => i.to === to))?.icon;
}
