import { useMutation } from "@tanstack/react-query";
import { Plus, Printer } from "lucide-react";
import { useState } from "react";
import { useNavigate } from "react-router-dom";

import { documentsApi } from "@/api/services/documents";
import { salesApi } from "@/api/services/sales";
import { ResourceListPage } from "@/components/patterns/ResourceListPage";
import { Badge } from "@/components/ui/Badge";
import { Button } from "@/components/ui/Button";
import { Select } from "@/components/ui/Field";
import { useToast } from "@/components/ui/ToastProvider";
import { PERMISSIONS } from "@/constants/permissions";
import { Can } from "@/permissions/Can";
import type { SalesOrder } from "@/types/sales";
import { friendlyErrorMessage } from "@/utils/apiError";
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
  const { push } = useToast();
  const [status, setStatus] = useState("");
  const [printingId, setPrintingId] = useState<string | null>(null);

  const printBillMutation = useMutation({
    mutationFn: async (orderId: string) => {
      setPrintingId(orderId);
      const doc = await documentsApi.generate("sales_invoice", orderId);
      await documentsApi.openDocument(doc.id);
    },
    onSuccess: () => {
      push({ variant: "success", title: "Bill / Invoice opened in a new tab" });
    },
    onError: (err) =>
      push({ variant: "error", title: "Couldn't generate bill", description: friendlyErrorMessage(err) }),
    onSettled: () => setPrintingId(null),
  });

  return (
    <ResourceListPage<SalesOrder>
      title="Sales Orders"
      description="Manage customer orders, stock fulfillment, payments, and printable PDF bills."
      queryKey={`sales-orders-${status}`}
      listFn={(params) => salesApi.list({ ...params, status: status || undefined })}
      rowKey={(o) => o.id}
      onRowClick={(o) => navigate(`/app/sales/${o.id}`)}
      searchPlaceholder="Search by order number, customer..."
      emptyTitle="No sales orders yet"
      emptyDescription="Sales made in POS or created directly will appear here."
      headerAction={
        <Can code={PERMISSIONS.order.create}>
          <Button onClick={() => navigate("/app/sales/new")}>
            <Plus className="h-4 w-4" /> New Order
          </Button>
        </Can>
      }
      extraFilters={
        <Select
          value={status}
          onChange={(e) => setStatus(e.target.value)}
          options={STATUS_OPTIONS}
          placeholder="All statuses"
          className="w-44"
        />
      }
      columns={[
        {
          key: "order_number",
          header: "Order #",
          render: (o) => <span className="font-semibold text-slate-900">{o.order_number}</span>,
        },
        {
          key: "customer_name_snapshot",
          header: "Customer",
          render: (o) => o.customer_name_snapshot || "Walk-in",
        },
        {
          key: "branch_name",
          header: "Branch",
          render: (o) => o.branch_name ?? "—",
        },
        {
          key: "total_amount",
          header: "Total",
          render: (o) => <span className="font-semibold text-slate-900">{formatMoney(o.total_amount, o.currency)}</span>,
        },
        {
          key: "status",
          header: "Status",
          render: (o) => <Badge status={statusVariant(o.status)}>{o.status.replace(/_/g, " ")}</Badge>,
        },
        {
          key: "order_date",
          header: "Date",
          render: (o) => formatDate(o.order_date),
        },
        {
          key: "actions",
          header: "",
          className: "text-right",
          render: (o) =>
            o.status !== "cancelled" ? (
              <div className="flex justify-end" onClick={(e) => e.stopPropagation()}>
                <Can code={PERMISSIONS.document.generate}>
                  <Button
                    size="sm"
                    variant="outline"
                    loading={printingId === o.id}
                    onClick={() => printBillMutation.mutate(o.id)}
                  >
                    <Printer className="h-3.5 w-3.5" /> Bill
                  </Button>
                </Can>
              </div>
            ) : null,
        },
      ]}
    />
  );
}
