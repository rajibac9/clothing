import { Plus } from "lucide-react";
import { useNavigate } from "react-router-dom";

import { platformApi } from "@/api/services/platform";
import { ResourceListPage } from "@/components/patterns/ResourceListPage";
import { ShopMark } from "@/components/shop/ShopMark";
import { Badge } from "@/components/ui/Badge";
import { Button } from "@/components/ui/Button";
import { Select } from "@/components/ui/Field";
import { useUrlState } from "@/hooks/useUrlState";
import type { ShopRow } from "@/types/platform";
import { formatDate, formatMoney, formatRelative } from "@/utils/format";

import { useOpenShop } from "./openShop";
import { SHOP_STATES, ShopState } from "./ShopState";

/** Every shop, its website, and who needs attention first. */
export function ShopsPage() {
  const navigate = useNavigate();
  const open = useOpenShop();
  const [status, setStatus] = useUrlState("status");

  return (
    <ResourceListPage<ShopRow>
      title="Shops"
      description="Every shop on the platform. The ones with website orders waiting come first."
      queryKey={`platform-shops-${status}`}
      listFn={(params) => platformApi.shops({ ...params, ...(status && { status }) })}
      rowKey={(s) => s.id}
      onRowClick={(s) => navigate(`/platform/shops/${s.id}`)}
      searchPlaceholder="Shop, owner's email or website"
      headerAction={
        <Button onClick={() => navigate("/platform/shops/new")}>
          <Plus className="h-4 w-4" /> Add a shop
        </Button>
      }
      extraFilters={
        <Select
          className="w-40"
          options={[{ value: "", label: "All states" }, ...Object.entries(SHOP_STATES).map(([value, { label }]) => ({ value, label }))]}
          value={status}
          onChange={(e) => setStatus(e.target.value)}
        />
      }
      emptyTitle={status ? "No shop is in this state" : "No shops yet"}
      columns={[
        {
          key: "name",
          header: "Shop",
          render: (s) => (
            <div className="flex items-center gap-3">
              <ShopMark name={s.name} className="h-9 w-9 rounded-lg" />
              <div className="min-w-0">
                <p className="font-semibold text-slate-900">{s.name}</p>
                <p className="text-[13px] text-slate-500">{s.owners[0]?.email ?? "No owner"}</p>
              </div>
            </div>
          ),
        },
        { key: "status", header: "State", render: (s) => <ShopState status={s.status} /> },
        {
          key: "sites",
          header: "Website",
          render: (s) =>
            s.sites.length === 0 ? (
              <span className="text-slate-500">None yet</span>
            ) : (
              s.sites.map((site) => (
                <div key={site.domain}>
                  <p>{site.domain}</p>
                  <p className="text-[13px] text-slate-500">{!site.is_active ? "Turned off" : site.last_seen_at ? `Last seen ${formatRelative(site.last_seen_at)}` : "Never connected"}</p>
                </div>
              ))
            ),
        },
        {
          key: "waiting_orders",
          header: "Waiting orders",
          numeric: true,
          render: (s) => (s.waiting_orders ? <Badge status="warning">{s.waiting_orders}</Badge> : <span className="text-slate-500">0</span>),
        },
        { key: "sales", header: "Sold in 30 days", numeric: true, render: (s) => formatMoney(s.sales) },
        { key: "last_order_at", header: "Last order", render: (s) => (s.last_order_at ? formatRelative(s.last_order_at) : <span className="text-slate-500">None yet</span>) },
        { key: "created_at", header: "Joined", render: (s) => formatDate(s.created_at) },
        {
          key: "open",
          header: "Go inside",
          render: (s) => (
            <Button
              size="sm"
              variant="outline"
              aria-label={`Open ${s.name}`}
              onClick={(e) => {
                e.stopPropagation();
                open(s.id);
              }}
            >
              Open
            </Button>
          ),
        },
      ]}
    />
  );
}
