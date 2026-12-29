import { useMutation } from "@tanstack/react-query";
import { Plus, Printer } from "lucide-react";
import { useState } from "react";
import { useNavigate } from "react-router-dom";

import { documentsApi } from "@/api/services/documents";
import { salesApi } from "@/api/services/sales";
import { useTenant } from "@/app/providers/TenantProvider";
import { PageHeader } from "@/components/layout/PageHeader";
import { ResourceListPage } from "@/components/patterns/ResourceListPage";
import { Button } from "@/components/ui/Button";
import { Select } from "@/components/ui/Field";
import { StatusBadge } from "@/components/ui/StatusBadge";
import { Tabs } from "@/components/ui/Tabs";
import { useToast } from "@/components/ui/ToastProvider";
import { PERMISSIONS } from "@/constants/permissions";
import { useUrlState } from "@/hooks/useUrlState";
import { Can } from "@/permissions/Can";
import type { SalesOrder } from "@/types/sales";
import { friendlyErrorMessage } from "@/utils/apiError";
import { formatDate, formatMoney } from "@/utils/format";

const STATUS_TABS = [
  { key: "", label: "All" },
  { key: "draft", label: "Draft" },
  { key: "confirmed", label: "To fulfil" },
  { key: "partially_fulfilled", label: "Partly fulfilled" },
  { key: "fulfilled", label: "Fulfilled" },
  { key: "closed", label: "Closed" },
  { key: "cancelled", label: "Cancelled" },
];

const SOURCE_OPTIONS = [
  { value: "website", label: "Website" },
  { value: "whatsapp,instagram,facebook,tiktok,viber,phone", label: "Chat and phone" },
  { value: "pos", label: "Till" },
];

export function SalesListPage() {
  const navigate = useNavigate();
  const { push } = useToast();
  const [status, setStatus] = useUrlState("status", "", "list");
  const [source, setSource] = useUrlState("source");
  const [branch, setBranch] = useUrlState("branch");
  const { branches } = useTenant();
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
    <div className="flex flex-col gap-4">
      <PageHeader
        title="Sales Orders"
        description="Every order, wherever the customer placed it."
        action={
          <Can code={PERMISSIONS.order.create}>
          <div className="flex gap-2">
            <Button variant="outline" onClick={() => navigate("/app/sales/chat")}>
              <Plus className="h-4 w-4" /> Chat Order
            </Button>
            <Button onClick={() => navigate("/app/sales/new")}>
              <Plus className="h-4 w-4" /> New Order
            </Button>
          </div>
        </Can>
        }
      />
      <Tabs items={STATUS_TABS} active={status} onChange={setStatus} />
      <ResourceListPage<SalesOrder>
      queryKey={`sales-orders-${status}-${source}-${branch}`}
      listFn={(params) => salesApi.list({ ...params, status: status || undefined, source: source || undefined, branch: branch || undefined })}
      rowKey={(o) => o.id}
      onRowClick={(o) => navigate(`/app/sales/${o.id}`)}
      searchPlaceholder="Search by order number, customer..."
      emptyTitle={status || source || branch ? "No orders here" : "No sales orders yet"}
      emptyDescription={status || source || branch ? undefined : "Orders from the website, a chat, the till or this page appear here."}
      extraFilters={
        <>
          <Select
            aria-label="Where they ordered"
            value={source}
            onChange={(e) => setSource(e.target.value)}
            options={SOURCE_OPTIONS}
            placeholder="Ordered anywhere"
            className="w-44"
          />
          {branches.length > 1 && (
            <Select
              aria-label="Branch"
              value={branch}
              onChange={(e) => setBranch(e.target.value)}
              options={branches.map((b) => ({ value: b.id, label: b.name }))}
              placeholder="All branches"
              className="w-44"
            />
          )}
        </>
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
          key: "source",
          header: "Ordered on",
          render: (o) => o.source_label || "—",
        },
        {
          key: "branch_name",
          header: "Branch",
          render: (o) => o.branch_name ?? "—",
        },
        {
          key: "total_amount",
          header: "Total", numeric: true,
          render: (o) => <span className="font-semibold text-slate-900">{formatMoney(o.total_amount, o.currency)}</span>,
        },
        {
          key: "status",
          header: "Status",
          render: (o) => <StatusBadge value={o.status} />,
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
                  <Button size="sm" variant="ghost" className="px-2" title="Print bill" aria-label={`Print the bill of ${o.order_number}`} loading={printingId === o.id} onClick={() => printBillMutation.mutate(o.id)}>
                    {printingId !== o.id && <Printer className="h-4 w-4" />}
                  </Button>
                </Can>
              </div>
            ) : null,
        },
      ]}
    />
    </div>
  );
}
