import { useNavigate } from "react-router-dom";

import { shopsApi } from "@/api/services/website";
import { useTenant } from "@/app/providers/TenantProvider";
import { ResourceListPage } from "@/components/patterns/ResourceListPage";
import { Badge } from "@/components/ui/Badge";
import { Button } from "@/components/ui/Button";
import { AccessDenied } from "@/pages/errors/AccessDenied";
import type { ShopRow } from "@/types/website";
import { formatDate, formatRelative } from "@/utils/format";
import { statusLabel, statusVariant } from "@/utils/statusVariant";

/** For platform administrators: every shop, its website, and who needs attention first. */
export function ShopsPage() {
  const { role, tenant, switchTenant } = useTenant();
  const navigate = useNavigate();
  if (role !== "superadmin") return <AccessDenied />;

  return (
    <ResourceListPage<ShopRow>
      title="All Shops"
      description="Every business on this platform. Open one to work in it as its administrator."
      queryKey="shops"
      listFn={shopsApi.list}
      rowKey={(s) => s.id}
      searchPlaceholder="Shop, email or website"
      emptyTitle="No shops found"
      columns={[
        {
          key: "name",
          header: "Shop",
          render: (s) => (
            <div>
              <p className="font-medium text-slate-900">{s.name}</p>
              <p className="text-xs text-slate-500">{s.email || s.phone || "No contact yet"}</p>
            </div>
          ),
        },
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
                  <p className="text-xs text-slate-500">
                    {!site.is_active ? "Turned off" : site.last_seen_at ? `Last seen ${formatRelative(site.last_seen_at)}` : "Never connected"}
                  </p>
                </div>
              ))
            ),
        },
        { key: "status", header: "Status", render: (s) => <Badge status={statusVariant(s.status)}>{statusLabel(s.status)}</Badge> },
        {
          key: "waiting_orders",
          header: "Waiting orders",
          render: (s) => (s.waiting_orders ? <Badge status="warning">{s.waiting_orders}</Badge> : <span className="text-slate-500">0</span>),
        },
        { key: "online_orders", header: "Website orders", render: (s) => s.online_orders },
        { key: "last_order_at", header: "Last order", render: (s) => formatRelative(s.last_order_at) },
        { key: "created_at", header: "Joined", render: (s) => formatDate(s.created_at) },
        {
          key: "open",
          header: "Work in it",
          render: (s) => (
            <Button
              size="sm"
              variant="outline"
              className="whitespace-nowrap"
              disabled={s.id === tenant?.id}
              onClick={() => {
                switchTenant(s.id);
                navigate("/app/dashboard");
              }}
            >
              {s.id === tenant?.id ? "You are here" : "Open"}
            </Button>
          ),
        },
      ]}
    />
  );
}
