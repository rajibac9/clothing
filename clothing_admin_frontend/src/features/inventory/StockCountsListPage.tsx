import { Plus } from "lucide-react";
import { useNavigate } from "react-router-dom";

import { inventoryApi } from "@/api/services/inventory";
import { ResourceListPage } from "@/components/patterns/ResourceListPage";
import { Button } from "@/components/ui/Button";
import { StatusBadge } from "@/components/ui/StatusBadge";
import { PERMISSIONS } from "@/constants/permissions";
import { Can } from "@/permissions/Can";
import type { StockCount } from "@/types/inventory-count";
import { formatDate, formatNumber } from "@/utils/format";

/** "3 didn't match", or how far a count is that nobody finished. */
function result(count: StockCount): string {
  const total = count.lines.length;
  if (count.status === "cancelled") return "-";
  if (count.status !== "completed") return `${formatNumber(count.lines.filter((l) => l.counted_quantity !== null).length)} of ${formatNumber(total)} counted`;
  const wrong = count.lines.filter((l) => Number(l.difference ?? 0) !== 0).length;
  return wrong ? `${formatNumber(wrong)} of ${formatNumber(total)} didn't match` : "Everything matched";
}

export function StockCountsListPage() {
  const navigate = useNavigate();
  return (
    <ResourceListPage<StockCount>
      title="Stock counts"
      description="Count what is really on the shelf, and the stock follows."
      queryKey="stock-counts"
      listFn={inventoryApi.listCounts}
      rowKey={(c) => c.id}
      onRowClick={(c) => navigate(`/app/inventory/counts/${c.id}`)}
      emptyTitle="No stock counts yet"
      emptyDescription="Count a shelf now and then. What is missing or extra shows at once."
      headerAction={
        <Can code={PERMISSIONS.inventoryCount.create}>
          <Button onClick={() => navigate("/app/inventory/counts/new")}>
            <Plus className="h-4 w-4" /> New count
          </Button>
        </Can>
      }
      columns={[
        { key: "warehouse_name", header: "Where", render: (c) => <span className="font-medium text-slate-900">{c.warehouse_name}</span> },
        { key: "lines", header: "Result", render: result },
        { key: "status", header: "Status", render: (c) => <StatusBadge value={c.status} /> },
        { key: "created_by_email", header: "Counted by", render: (c) => c.created_by_email ?? "-" },
        { key: "created_at", header: "Date", render: (c) => formatDate(c.created_at) },
      ]}
    />
  );
}
