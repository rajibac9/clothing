import { NavLink, Outlet } from "react-router-dom";

import { PageHeader } from "@/components/layout/PageHeader";
import { PERMISSIONS } from "@/constants/permissions";
import { Can } from "@/permissions/Can";
import { cn } from "@/utils/cn";

const SECTIONS = [
  { to: "/app/settings", label: "Overview", end: true },
  { to: "/app/settings/business", label: "Business" },
  { to: "/app/settings/branches", label: "Branches", permission: PERMISSIONS.branch.view },
  { to: "/app/inventory/warehouses", label: "Warehouses", permission: PERMISSIONS.warehouse.view },
  { to: "/app/settings/sales", label: "Sales" },
  { to: "/app/settings/purchase", label: "Purchase" },
  { to: "/app/settings/pos", label: "POS" },
  { to: "/app/settings/tax", label: "Tax" },
  { to: "/app/settings/documents", label: "Documents" },
  { to: "/app/settings/numbering", label: "Numbering", permission: PERMISSIONS.setting.manage },
  { to: "/app/settings/ecommerce", label: "E-commerce", permission: PERMISSIONS.store.view },
  { to: "/app/settings/preferences", label: "My Preferences", noPermission: true },
];

/** Every section its own small GET/PATCH pair (Phase 24 spec section 59)
 * -- the frontend mirrors that with one route per section rather than
 * one giant settings form. */
export function SettingsLayout() {
  return (
    <div className="flex flex-col gap-4">
      <PageHeader title="Settings" description="Configure how your business runs." />
      <div className="flex flex-col gap-6 md:flex-row">
        <nav className="flex shrink-0 flex-row gap-1 overflow-x-auto md:w-48 md:flex-col">
          {SECTIONS.map((section) => {
            const link = (
              <NavLink
                key={section.to}
                to={section.to}
                end={section.end}
                className={({ isActive }) =>
                  cn(
                    "whitespace-nowrap rounded-lg px-3 py-2 text-sm font-medium",
                    isActive ? "bg-brand-50 text-brand-700" : "text-slate-600 hover:bg-slate-100",
                  )
                }
              >
                {section.label}
              </NavLink>
            );
            return section.noPermission || !section.permission ? link : <Can key={section.to} code={section.permission}>{link}</Can>;
          })}
        </nav>
        <div className="min-w-0 flex-1">
          <Outlet />
        </div>
      </div>
    </div>
  );
}
