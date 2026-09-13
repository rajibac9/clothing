import { Badge } from "@/components/ui/Badge";
import { ResourceListPage } from "@/components/patterns/ResourceListPage";
import { inventoryApi } from "@/api/services/inventory";
import type { StockCount } from "@/types/inventory-count";
import { formatDate } from "@/utils/format";
import { statusVariant } from "@/utils/statusVariant";

export function StockCountsListPage() {
  return (
    <ResourceListPage<StockCount>
      title="Stock Counts"
      description="Physical stock counts and their reconciliation status."
      queryKey="stock-counts"
      listFn={inventoryApi.listCounts}
      rowKey={(c) => c.id}
      emptyTitle="No stock counts yet"
      columns={[
        { key: "warehouse_name", header: "Warehouse", render: (c) => c.warehouse_name },
        { key: "lines", header: "Lines", render: (c) => c.lines.length },
        { key: "status", header: "Status", render: (c) => <Badge status={statusVariant(c.status)}>{c.status}</Badge> },
        { key: "created_by_email", header: "Created By", render: (c) => c.created_by_email ?? "-" },
        { key: "created_at", header: "Created", render: (c) => formatDate(c.created_at) },
      ]}
    />
  );
}
