import { Check, ChevronDown, MapPin } from "lucide-react";

import { useTenant } from "@/app/providers/TenantProvider";
import { Dropdown, DropdownItem } from "@/components/ui/Dropdown";

/** Branch context filter (spec section 10). "All Branches" (branch =
 * null) is always available; picking a branch narrows inventory/sales/
 * POS/purchases/reports views that support the filter. The backend
 * re-validates branch access on every request regardless of this. */
export function BranchSwitcher() {
  const { branch, branches, switchBranch } = useTenant();
  if (branches.length === 0) return null;

  return (
    <Dropdown
      align="left"
      trigger={({ toggle }) => (
        <button
          type="button"
          onClick={toggle}
          className="flex items-center gap-2 rounded-lg border border-slate-200 px-2.5 py-1.5 text-sm text-slate-600 hover:bg-slate-100"
        >
          <MapPin className="h-4 w-4 text-slate-400" />
          {branch ? branch.name : "All Branches"}
          <ChevronDown className="h-3.5 w-3.5 text-slate-400" />
        </button>
      )}
    >
      {(close) => (
        <>
          <DropdownItem
            onClick={() => {
              switchBranch(null);
              close();
            }}
          >
            <span className="flex flex-1 items-center justify-between gap-2">
              All Branches
              {!branch && <Check className="h-4 w-4 text-brand-600" />}
            </span>
          </DropdownItem>
          {branches.map((b) => (
            <DropdownItem
              key={b.id}
              onClick={() => {
                switchBranch(b.id);
                close();
              }}
            >
              <span className="flex flex-1 items-center justify-between gap-2">
                {b.name}
                {branch?.id === b.id && <Check className="h-4 w-4 text-brand-600" />}
              </span>
            </DropdownItem>
          ))}
        </>
      )}
    </Dropdown>
  );
}
