import { Building2, Check, ChevronDown } from "lucide-react";

import { useTenant } from "@/app/providers/TenantProvider";
import { Dropdown, DropdownItem } from "@/components/ui/Dropdown";

/** Business switcher (spec section 9) -- shown only when the user
 * actually belongs to more than one tenant. */
export function TenantSwitcher() {
  const { tenant, tenants, switchTenant } = useTenant();
  if (!tenant) return null;
  if (tenants.length <= 1) {
    return (
      <div className="flex items-center gap-2 rounded-lg px-2 py-1.5 text-sm font-medium text-slate-700">
        <Building2 className="h-4 w-4 text-slate-400" />
        {tenant.name}
      </div>
    );
  }

  return (
    <Dropdown
      align="left"
      trigger={({ toggle }) => (
        <button
          type="button"
          onClick={toggle}
          className="flex items-center gap-2 rounded-lg px-2 py-1.5 text-sm font-medium text-slate-700 hover:bg-slate-100"
        >
          <Building2 className="h-4 w-4 text-slate-400" />
          {tenant.name}
          <ChevronDown className="h-3.5 w-3.5 text-slate-400" />
        </button>
      )}
    >
      {(close) => (
        <>
          <div className="px-3 py-1.5 text-xs font-semibold uppercase tracking-wide text-slate-400">
            Switch business
          </div>
          {tenants.map((t) => (
            <DropdownItem
              key={t.id}
              onClick={() => {
                switchTenant(t.id);
                close();
              }}
            >
              <span className="flex flex-1 items-center justify-between gap-2">
                {t.name}
                {t.id === tenant.id && <Check className="h-4 w-4 text-brand-600" />}
              </span>
            </DropdownItem>
          ))}
        </>
      )}
    </Dropdown>
  );
}
