import { Badge } from "@/components/ui/Badge";
import { ResourceListPage } from "@/components/patterns/ResourceListPage";
import { loyaltyApi } from "@/api/services/promotions";
import type { LoyaltyAccount } from "@/types/promotions";
import { formatNumber } from "@/utils/format";
import { statusVariant } from "@/utils/statusVariant";

export function LoyaltyListPage() {
  return (
    <ResourceListPage<LoyaltyAccount>
      title="Loyalty Accounts"
      description="Customer loyalty program membership and point balances."
      queryKey="loyalty-accounts"
      listFn={loyaltyApi.listAccounts}
      rowKey={(a) => a.id}
      emptyTitle="No loyalty accounts yet"
      columns={[
        { key: "customer_name", header: "Customer", render: (a) => <span className="font-medium text-slate-900">{a.customer_name}</span> },
        { key: "program_name", header: "Program", render: (a) => a.program_name },
        { key: "current_tier_name", header: "Tier", render: (a) => a.current_tier_name ?? "-" },
        { key: "points_balance", header: "Points Balance", render: (a) => formatNumber(a.points_balance) },
        { key: "status", header: "Status", render: (a) => <Badge status={statusVariant(a.status)}>{a.status}</Badge> },
      ]}
    />
  );
}
