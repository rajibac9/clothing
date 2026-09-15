import { Plus } from "lucide-react";
import { useState } from "react";
import { useNavigate } from "react-router-dom";

import { salesApi } from "@/api/services/sales";
import { Badge } from "@/components/ui/Badge";
import { Button } from "@/components/ui/Button";
import { Select } from "@/components/ui/Field";
import { ResourceListPage } from "@/components/patterns/ResourceListPage";
import { Can } from "@/permissions/Can";
import { PERMISSIONS } from "@/constants/permissions";
import type { SalesOrder } from "@/types/sales";
import { formatDate, formatMoney } from "@/utils/format";
import { statusVariant } from "@/utils/statusVariant";

const STATUS_OPTIONS = [
  { value: "draft", label: "Draft" },
  { value: "confirmed", label: "Confirmed" },
  { value: "processing", label: "Processing" },
  { value: "partially_fulfilled", label: "Partially Fulfilled" },
  { value: "fulfilled", label: "Fulfilled" },
  { value: "cancelled", label: "Cancelled" },
  { value: "closed", label: "Closed" },
];

export function SalesListPage() {
  const navigate = useNavigate();
  const [status, setStatus] = useState("");

  return (
    <ResourceListPage<SalesOrder>
      title="Sales Orders"
      description="Every sale recorded across your business."
      queryKey={`sales-orders-${status}`}
      listFn={(params) => salesApi.list({ ...params, status: status || undefined })}
      rowKey={(o) => o.id}
      onRowClick={(o) => navigate(`/app/sales/${o.id}`)}
      searchPlaceholder="Search by order number, customer..."
      emptyTitle="No sales yet"
      emptyDescription="Sales made in POS or created directly will appear here."
      headerAction={
        <Can code={PERMISSIONS.order.create}>
          <Button onClick={() => navigate("/app/sales/new")}>
            <Plus className="h-4 w-4" /> New Sale
          </Button>
        </Can>
      }
      extraFilters={<Select value={status} onChange={(e) => setStatus(e.target.value)} options={STATUS_OPTIONS} placeholder="All statuses" className="w-44" />}
      columns={[
        { key: "order_number", header: "Order #", render: (o) => <span className="font-medium text-slate-900">{o.order_number}</span> },
        { key: "customer_name_snapshot", header: "Customer", render: (o) => o.customer_name_snapshot || "Walk-in" },
        { key: "branch_name", header: "Branch", render: (o) => o.branch_name ?? "-" },
        { key: "total_amount", header: "Total", render: (o) => formatMoney(o.total_amount, o.currency) },
        { key: "status", header: "Status", render: (o) => <Badge status={statusVariant(o.status)}>{o.status.replace(/_/g, " ")}</Badge> },
        { key: "order_date", header: "Date", render: (o) => formatDate(o.order_date) },
      ]}
    />
  );
}
