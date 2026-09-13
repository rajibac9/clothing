import { Badge } from "@/components/ui/Badge";
import { ResourceListPage } from "@/components/patterns/ResourceListPage";
import { promotionsApi } from "@/api/services/promotions";
import type { Promotion } from "@/types/promotions";
import { statusVariant } from "@/utils/statusVariant";

export function PromotionsListPage() {
  return (
    <ResourceListPage<Promotion>
      title="Promotions"
      description="Discounts and offers running across your store."
      queryKey="promotions"
      listFn={promotionsApi.list}
      rowKey={(p) => p.id}
      emptyTitle="No promotions yet"
      columns={[
        { key: "name", header: "Name", render: (p) => <span className="font-medium text-slate-900">{p.name}</span> },
        { key: "code", header: "Code", render: (p) => p.code || "-" },
        { key: "promotion_type", header: "Type", render: (p) => <span className="capitalize">{p.promotion_type.replace(/_/g, " ")}</span> },
        { key: "usage_count", header: "Used", render: (p) => `${p.usage_count}${p.usage_limit ? ` / ${p.usage_limit}` : ""}` },
        { key: "status", header: "Status", render: (p) => <Badge status={statusVariant(p.status)}>{p.status}</Badge> },
      ]}
    />
  );
}
