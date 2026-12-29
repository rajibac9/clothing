import { Plus } from "lucide-react";
import { useNavigate } from "react-router-dom";

import { returnsApi } from "@/api/services/returns";
import { Button } from "@/components/ui/Button";
import { Select } from "@/components/ui/Field";
import { ResourceListPage } from "@/components/patterns/ResourceListPage";
import { StatusBadge } from "@/components/ui/StatusBadge";
import { Can } from "@/permissions/Can";
import { PERMISSIONS } from "@/constants/permissions";
import { useUrlState } from "@/hooks/useUrlState";
import type { SalesReturn } from "@/types/returns";
import { formatDate, formatMoney } from "@/utils/format";

const STATUS_OPTIONS = [
  { value: "draft", label: "Draft" },
  { value: "requested", label: "Requested" },
  { value: "approved", label: "Approved" },
  { value: "received", label: "Received" },
  { value: "completed", label: "Completed" },
  { value: "rejected", label: "Rejected" },
  { value: "cancelled", label: "Cancelled" },
];

export function ReturnsListPage() {
  const navigate = useNavigate();
  const [status, setStatus] = useUrlState("status");

  return (
    <ResourceListPage<SalesReturn>
      title="Returns"
      description="Pieces customers brought back."
      queryKey={`sales-returns-${status}`}
      listFn={(params) => returnsApi.list({ ...params, status: status || undefined })}
      rowKey={(r) => r.id}
      onRowClick={(r) => navigate(`/app/sales/returns/${r.id}`)}
      emptyTitle="No returns yet"
      emptyDescription="When a customer brings something back, start here: the piece goes back in stock and the money back to them."
      headerAction={
        <Can code={PERMISSIONS.returnRecord.create}>
          <Button onClick={() => navigate("/app/sales/returns/new")}>
            <Plus className="h-4 w-4" /> New return
          </Button>
        </Can>
      }
      extraFilters={<Select value={status} onChange={(e) => setStatus(e.target.value)} options={STATUS_OPTIONS} placeholder="All statuses" className="w-44" />}
      columns={[
        { key: "return_number", header: "Return #", render: (r) => <span className="font-medium text-slate-900">{r.return_number}</span> },
        { key: "sales_order_number", header: "Order", render: (r) => r.sales_order_number },
        { key: "warehouse_name", header: "Warehouse", render: (r) => r.warehouse_name },
        { key: "total_refund_amount", header: "Refund", numeric: true, render: (r) => formatMoney(r.total_refund_amount) },
        { key: "status", header: "Status", render: (r) => <StatusBadge value={r.status} /> },
        { key: "created_at", header: "Date", render: (r) => formatDate(r.created_at) },
      ]}
    />
  );
}
