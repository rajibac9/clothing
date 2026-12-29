import type { Permission } from "@/types/roles";
import { statusLabel } from "@/utils/statusVariant";

/** The parts of the shop, in the words and the order of the menu. */
const AREAS: [module: string, name: string][] = [
  ["sales", "Orders"],
  ["pos", "Point of sale"],
  ["returns", "Returns"],
  ["payments", "Payments"],
  ["products", "Products"],
  ["inventory", "Stock"],
  ["warehouses", "Warehouses"],
  ["purchasing", "Purchases"],
  ["suppliers", "Suppliers"],
  ["customers", "Customers"],
  ["loyalty", "Loyalty"],
  ["promotions", "Promotions"],
  ["expenses", "Expenses"],
  ["accounting", "Accounting"],
  ["reports", "Reports"],
  ["integrations", "Website"],
  ["employees", "Employees"],
  ["roles", "Roles"],
  ["tenants", "The shop and its team"],
  ["business", "Business details"],
  ["branches", "Branches"],
  ["documents", "Documents"],
  ["notifications", "Notifications"],
  ["settings", "Settings"],
];

const FIRST = ["view", "create", "update", "delete"];
const place = (list: string[], value: string) => (list.includes(value) ? list.indexOf(value) : list.length);

export interface PermissionArea {
  name: string;
  things: { name: string; actions: Permission[] }[];
}

/** Codes such as `sales.order.cancel` as "Orders: Order: Cancel", only those that match `text`. */
export function permissionAreas(permissions: Permission[], text = ""): PermissionArea[] {
  const wanted = text.trim().toLowerCase();
  const names = new Map(AREAS);
  const byModule = new Map<string, Map<string, Permission[]>>();
  for (const p of permissions) {
    const area = names.get(p.module) ?? statusLabel(p.module);
    if (wanted && !`${area} ${p.name} ${p.resource.replace(/_/g, " ")} ${p.action}`.toLowerCase().includes(wanted)) continue;
    const things = byModule.get(p.module) ?? new Map<string, Permission[]>();
    things.set(p.resource, [...(things.get(p.resource) ?? []), p]);
    byModule.set(p.module, things);
  }
  const order = AREAS.map(([module]) => module);
  return [...byModule]
    .sort(([a], [b]) => place(order, a) - place(order, b))
    .map(([module, things]) => ({
      name: names.get(module) ?? statusLabel(module),
      things: [...things].map(([resource, actions]) => ({
        name: statusLabel(resource),
        actions: actions.sort((a, b) => place(FIRST, a.action) - place(FIRST, b.action)),
      })),
    }));
}
