import { Plus } from "lucide-react";
import { useNavigate } from "react-router-dom";

import { inventoryApi } from "@/api/services/inventory";
import { Badge } from "@/components/ui/Badge";
import { Button } from "@/components/ui/Button";
import { ResourceListPage } from "@/components/patterns/ResourceListPage";
import { Can } from "@/permissions/Can";
import { PERMISSIONS } from "@/constants/permissions";
import type { StockTransfer } from "@/types/inventory";
import { formatDate } from "@/utils/format";
import { statusVariant } from "@/utils/statusVariant";

export function TransfersListPage() {
  const navigate = useNavigate();

  return (
    <ResourceListPage<StockTransfer>
      title="Stock Transfers"
      description="Move stock between your warehouses."
      queryKey="stock-transfers"
      listFn={inventoryApi.listTransfers}
      rowKey={(t) => t.id}
      onRowClick={(t) => navigate(`/app/inventory/transfers/${t.id}`)}
      searchPlaceholder="Search by reference..."
      emptyTitle="No transfers yet"
      emptyDescription="Move stock between warehouses to see transfers here."
      headerAction={
        <Can code={PERMISSIONS.inventoryTransfer.create}>
          <Button onClick={() => navigate("/app/inventory/transfers/new")}>
            <Plus className="h-4 w-4" /> New Transfer
          </Button>
        </Can>
      }
      columns={[
        {
          key: "reference",
          header: "Reference",
          render: (t) => <span className="font-medium text-slate-900">{t.reference || t.id.slice(0, 8)}</span>,
        },
        { key: "source_warehouse_name", header: "From", render: (t) => t.source_warehouse_name },
        { key: "destination_warehouse_name", header: "To", render: (t) => t.destination_warehouse_name },
        { key: "lines", header: "Lines", render: (t) => t.lines.length },
        { key: "status", header: "Status", render: (t) => <Badge status={statusVariant(t.status)}>{t.status}</Badge> },
        { key: "created_at", header: "Created", render: (t) => formatDate(t.created_at) },
      ]}
    />
  );
}
