import { useQueryClient } from "@tanstack/react-query";
import { LogOut } from "lucide-react";
import { useNavigate } from "react-router-dom";

import { OPEN_SHOP_KEY } from "@/api/tenantStore";
import { useTenant } from "@/app/providers/TenantProvider";
import { ShopMark } from "@/components/shop/ShopMark";

/** Over every page of a shop that a platform admin went into: whose shop it is, and the way out. */
export function VisitBar() {
  const { tenant } = useTenant();
  const navigate = useNavigate();
  const queryClient = useQueryClient();
  if (!tenant) return null;

  const leave = () => {
    localStorage.removeItem(OPEN_SHOP_KEY);
    navigate(`/platform/shops/${tenant.id}`);
    // The pages are gone by the next moment; what they knew goes with them.
    window.setTimeout(() => queryClient.removeQueries({ type: "inactive" }));
  };

  return (
    <div role="region" aria-label="Platform admin" className="flex shrink-0 items-center gap-2.5 border-b border-warning-200 bg-warning-50 px-3 py-1.5 text-[13px] text-warning-800 md:px-8 print:hidden">
      <ShopMark name={tenant.name} className="h-5 w-5 rounded" />
      <p className="min-w-0 flex-1 truncate">
        You are inside <strong className="font-semibold">{tenant.name}</strong>
        {tenant.status === "suspended" ? ", which is paused." : <span className="hidden sm:inline"> as platform admin. What you change here is the shop&rsquo;s real data.</span>}
      </p>
      <button type="button" onClick={leave} className="flex shrink-0 items-center gap-1.5 rounded-md border border-warning-300 px-2.5 py-1 font-semibold hover:bg-warning-100">
        <LogOut aria-hidden className="h-3.5 w-3.5" /> Leave the shop
      </button>
    </div>
  );
}
