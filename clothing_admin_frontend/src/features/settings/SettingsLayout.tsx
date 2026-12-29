import { NavLink, Outlet } from "react-router-dom";

import { PageHeader } from "@/components/layout/PageHeader";
import { PERMISSIONS } from "@/constants/permissions";
import { useCan } from "@/permissions/useCan";
import { cn } from "@/utils/cn";

const GROUPS: { title: string; pages: { to: string; label: string; end?: boolean; permission?: string }[] }[] = [
  {
    title: "The shop",
    pages: [
      { to: "/app/settings", label: "Overview", end: true },
      { to: "/app/settings/business", label: "Business" },
      { to: "/app/settings/branches", label: "Branches", permission: PERMISSIONS.branch.view },
      { to: "/app/inventory/warehouses", label: "Warehouses", permission: PERMISSIONS.warehouse.view },
    ],
  },
  {
    title: "Selling and buying",
    pages: [
      { to: "/app/settings/sales", label: "Sales" },
      { to: "/app/settings/pos", label: "Point of sale" },
      { to: "/app/settings/purchase", label: "Buying" },
      { to: "/app/settings/ecommerce", label: "Online stores", permission: PERMISSIONS.store.view },
    ],
  },
  {
    title: "Bills",
    pages: [
      { to: "/app/settings/tax", label: "VAT" },
      { to: "/app/settings/documents", label: "What bills show" },
      { to: "/app/settings/numbering", label: "Numbers", permission: PERMISSIONS.setting.manage },
    ],
  },
  { title: "You", pages: [{ to: "/app/settings/preferences", label: "How it looks" }] },
];

export function SettingsLayout() {
  const { can } = useCan();
  return (
    <div className="flex flex-col gap-5">
      <PageHeader title="Settings" />
      <div className="flex flex-col gap-6 lg:flex-row lg:gap-10">
        <nav aria-label="Settings" className="flex shrink-0 flex-row gap-1 overflow-x-auto [scrollbar-width:none] lg:w-48 lg:flex-col lg:gap-5">
          {GROUPS.map((group) => (
            <div key={group.title} className="flex flex-row gap-1 lg:flex-col lg:gap-0.5">
              <p className="hidden px-3 pb-1 text-xs font-medium text-slate-500 lg:block">{group.title}</p>
              {group.pages
                .filter((page) => !page.permission || can(page.permission))
                .map((page) => (
                  <NavLink
                    key={page.to}
                    to={page.to}
                    end={page.end}
                    className={({ isActive }) =>
                      cn("rounded-lg px-3 py-2 text-sm whitespace-nowrap transition-colors", isActive ? "bg-slate-200/70 font-semibold text-slate-900" : "text-slate-600 hover:bg-slate-100 hover:text-slate-900")
                    }
                  >
                    {page.label}
                  </NavLink>
                ))}
            </div>
          ))}
        </nav>
        <div className="max-w-3xl min-w-0 flex-1">
          <Outlet />
        </div>
      </div>
    </div>
  );
}
