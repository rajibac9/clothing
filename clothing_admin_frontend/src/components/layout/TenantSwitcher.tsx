import { Check, ChevronsUpDown } from "lucide-react";

import { useTenant } from "@/app/providers/TenantProvider";
import { ShopMark } from "@/components/shop/ShopMark";
import { Dropdown, DropdownItem } from "@/components/ui/Dropdown";
import { cn } from "@/utils/cn";

/** Whose shop this is, and the way to another one for who works in several. */
export function TenantSwitcher({ compact = false }: { compact?: boolean }) {
  const { tenant, tenants, switchTenant } = useTenant();
  if (!tenant) return null;
  const several = tenants.length > 1;

  const shop = (
    <>
      <ShopMark name={tenant.name} className="h-9 w-9 rounded-lg" />
      <span className={cn("min-w-0 flex-1 truncate text-left text-sm font-semibold text-slate-900", compact && "sr-only")}>{tenant.name}</span>
    </>
  );
  const look = cn("flex w-full items-center gap-2.5 rounded-lg px-1.5 py-1.5", compact && "justify-center px-0");
  if (!several) {
    return (
      <div className={look} title={compact ? tenant.name : undefined}>
        {shop}
      </div>
    );
  }

  return (
    <Dropdown
      align="left"
      className="max-h-[70vh] w-60 overflow-y-auto"
      trigger={({ open, toggle }) => (
        <button type="button" onClick={toggle} aria-expanded={open} title={compact ? tenant.name : "Change shop"} className={cn(look, "hover:bg-slate-100")}>
          {shop}
          {!compact && <ChevronsUpDown className="h-3.5 w-3.5 shrink-0 text-slate-400" />}
        </button>
      )}
    >
      {(close) => (
        <>
          <p className="px-3 py-1 text-xs text-slate-500">Change shop</p>
          {tenants.map((t) => (
            <DropdownItem
              key={t.id}
              disabled={t.status === "suspended" || t.status === "inactive"}
              onClick={() => {
                if (t.id !== tenant.id) switchTenant(t.id);
                close();
              }}
            >
              <ShopMark name={t.name} className="h-6 w-6 rounded-md" />
              <span className="min-w-0 flex-1 truncate">{t.name}</span>
              {(t.status === "suspended" || t.status === "inactive") && <span className="text-xs">Paused</span>}
              {t.id === tenant.id && <Check aria-label="Open now" className="h-4 w-4 text-brand-600" />}
            </DropdownItem>
          ))}
        </>
      )}
    </Dropdown>
  );
}
