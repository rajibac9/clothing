import { Plus } from "lucide-react";
import { useNavigate } from "react-router-dom";

import { purchasingApi } from "@/api/services/purchasing";
import { Button } from "@/components/ui/Button";
import { Select } from "@/components/ui/Field";
import { ResourceListPage } from "@/components/patterns/ResourceListPage";
import { StatusBadge } from "@/components/ui/StatusBadge";
import { Can } from "@/permissions/Can";
import { PERMISSIONS } from "@/constants/permissions";
import { useUrlState } from "@/hooks/useUrlState";
import type { PurchaseOrder } from "@/types/purchasing";
import { formatDate, formatMoney } from "@/utils/format";

const STATUS_OPTIONS = [
  { value: "draft", label: "Draft" },
  { value: "submitted", label: "Submitted" },
  { value: "approved", label: "Approved" },
  { value: "sent", label: "Sent" },
  { value: "partially_received", label: "Partly arrived" },
  { value: "received", label: "Received" },
  { value: "cancelled", label: "Cancelled" },
  { value: "closed", label: "Closed" },
];

export function PurchasesListPage() {
  const navigate = useNavigate();
  const [status, setStatus] = useUrlState("status");

  return (
    <ResourceListPage<PurchaseOrder>
      title="Purchases"
      description="What you ordered from suppliers, and what has arrived."
      queryKey={`purchase-orders-${status}`}
      listFn={(params) => purchasingApi.list({ ...params, status: status || undefined })}
      rowKey={(o) => o.id}
      onRowClick={(o) => navigate(`/app/purchases/${o.id}`)}
      searchPlaceholder="Search by PO number, supplier..."
      emptyTitle="No purchase orders yet"
      emptyDescription="Write down what you order from a supplier. When it arrives, one press puts it in stock."
      headerAction={
        <Can code={PERMISSIONS.purchaseOrder.create}>
          <Button onClick={() => navigate("/app/purchases/new")}>
            <Plus className="h-4 w-4" /> New purchase
          </Button>
        </Can>
      }
      extraFilters={<Select value={status} onChange={(e) => setStatus(e.target.value)} options={STATUS_OPTIONS} placeholder="All statuses" className="w-48" />}
      columns={[
        { key: "po_number", header: "PO #", render: (o) => <span className="font-medium text-slate-900">{o.po_number}</span> },
        { key: "supplier_name", header: "Supplier", render: (o) => o.supplier_name },
        { key: "warehouse_name", header: "Warehouse", render: (o) => o.warehouse_name },
        { key: "total_amount", header: "Total", numeric: true, render: (o) => formatMoney(o.total_amount, o.currency) },
        { key: "status", header: "Status", render: (o) => <StatusBadge value={o.status} /> },
        { key: "order_date", header: "Date", render: (o) => formatDate(o.order_date) },
      ]}
    />
  );
}
