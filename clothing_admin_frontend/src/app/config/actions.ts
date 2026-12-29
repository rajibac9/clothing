import { Boxes, FileText, MessageCircle, Package, Receipt, ShoppingCart, Truck, UserPlus, Users, Wallet, type LucideIcon } from "lucide-react";

import { PERMISSIONS } from "@/constants/permissions";

export interface QuickAction {
  label: string;
  icon: LucideIcon;
  to: string;
  permission: string;
  /** Also in the "New" menu, for the ones used every day. */
  daily?: boolean;
}

/** Things to start, from the search box or the "New" menu. The same addresses
 * and permissions as the buttons on the pages themselves. */
export const ACTIONS: QuickAction[] = [
  { label: "New Sale", icon: Receipt, to: "/app/sales/new", permission: PERMISSIONS.order.create, daily: true },
  { label: "New Chat Order", icon: MessageCircle, to: "/app/sales/chat", permission: PERMISSIONS.order.create, daily: true },
  { label: "New Product", icon: Package, to: "/app/products/new", permission: PERMISSIONS.product.create, daily: true },
  { label: "Receive Stock", icon: Boxes, to: "/app/inventory/receive", permission: PERMISSIONS.inventoryStock.receive, daily: true },
  { label: "New Purchase Order", icon: Truck, to: "/app/purchases/new", permission: PERMISSIONS.purchaseOrder.create, daily: true },
  { label: "New Expense", icon: Wallet, to: "/app/expenses/new", permission: PERMISSIONS.expense.create, daily: true },
  { label: "New Customer", icon: UserPlus, to: "/app/customers/new", permission: PERMISSIONS.customer.create, daily: true },
  { label: "Open POS", icon: ShoppingCart, to: "/app/pos", permission: PERMISSIONS.posSale.create },
  { label: "New Supplier", icon: Users, to: "/app/suppliers/new", permission: PERMISSIONS.supplier.create },
  { label: "New Stock Transfer", icon: Boxes, to: "/app/inventory/transfers/new", permission: PERMISSIONS.inventoryTransfer.create },
  { label: "New Journal Entry", icon: FileText, to: "/app/accounting/journals/new", permission: PERMISSIONS.accountingJournal.create },
];
