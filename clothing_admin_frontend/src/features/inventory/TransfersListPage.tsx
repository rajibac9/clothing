import { Plus } from "lucide-react";
import { useNavigate } from "react-router-dom";

import { inventoryApi } from "@/api/services/inventory";
import { Button } from "@/components/ui/Button";
import { ResourceListPage } from "@/components/patterns/ResourceListPage";
import { StatusBadge } from "@/components/ui/StatusBadge";
import { Can } from "@/permissions/Can";
import { PERMISSIONS } from "@/constants/permissions";
import type { StockTransfer } from "@/types/inventory";
import { formatDate, formatNumber } from "@/utils/format";

export function TransfersListPage() {
  const navigate = useNavigate();

  return (
    <ResourceListPage<StockTransfer>
      title="Transfers"
      description="Pieces moved from one warehouse to another."
      queryKey="stock-transfers"
      listFn={inventoryApi.listTransfers}
      rowKey={(t) => t.id}
      onRowClick={(t) => navigate(`/app/inventory/transfers/${t.id}`)}
      searchPlaceholder="Search by note or number"
      emptyTitle="No transfers yet"
      emptyDescription="When pieces go from the back room to the shop floor, write the move here so both counts stay right."
      headerAction={
        <Can code={PERMISSIONS.inventoryTransfer.create}>
          <Button onClick={() => navigate("/app/inventory/transfers/new")}>
            <Plus className="h-4 w-4" /> New transfer
          </Button>
        </Can>
      }
      columns={[
        {
          key: "reference",
          header: "Note",
          render: (t) => <span className="font-medium text-slate-900">{t.reference || `${t.source_warehouse_name} to ${t.destination_warehouse_name}`}</span>,
        },
        { key: "source_warehouse_name", header: "From", render: (t) => t.source_warehouse_name },
        { key: "destination_warehouse_name", header: "To", render: (t) => t.destination_warehouse_name },
        { key: "lines", header: "Pieces", numeric: true, render: (t) => formatNumber(t.lines.reduce((sum, l) => sum + Number(l.quantity), 0)) },
        { key: "status", header: "Status", render: (t) => <StatusBadge value={t.status} /> },
        { key: "created_at", header: "Date", render: (t) => formatDate(t.created_at) },
      ]}
    />
  );
}
