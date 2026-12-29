import { useNavigate } from "react-router-dom";

import { paymentsApi } from "@/api/services/payments";
import { Select } from "@/components/ui/Field";
import { PageHeader } from "@/components/layout/PageHeader";
import { ResourceListPage } from "@/components/patterns/ResourceListPage";
import { StatusBadge } from "@/components/ui/StatusBadge";
import { Tabs } from "@/components/ui/Tabs";
import { Can } from "@/permissions/Can";
import { PERMISSIONS } from "@/constants/permissions";
import { useUrlState } from "@/hooks/useUrlState";
import type { Payment } from "@/types/payments";
import { formatDate, formatMoney } from "@/utils/format";
import { PaymentMethodsPanel } from "./PaymentMethodsPanel";

const STATUS_OPTIONS = [
  { value: "pending", label: "Unpaid" },
  { value: "partially_paid", label: "Partially paid" },
  { value: "paid", label: "Paid" },
  { value: "overpaid", label: "Paid too much" },
  { value: "refunded", label: "Refunded" },
  { value: "cancelled", label: "Cancelled" },
];

/** The payments, and next to them the ways to pay that staff can choose. */
export function PaymentsListPage() {
  const navigate = useNavigate();
  const [tab, setTab] = useUrlState("tab", "payments", "list");
  const [status, setStatus] = useUrlState("status");

  return (
    <div className="flex flex-col gap-4">
      <PageHeader title="Payments" description="What each order owes and what has come in." />
      <Tabs
        items={[
          { key: "payments", label: "Payments" },
          { key: "methods", label: "Ways to pay" },
        ]}
        active={tab}
        onChange={setTab}
      />

      {tab === "payments" && (
        <ResourceListPage<Payment>
          queryKey={`payments-${status}`}
          listFn={(params) => paymentsApi.list({ ...params, status: status || undefined })}
          rowKey={(p) => p.id}
          onRowClick={(p) => navigate(`/app/payments/${p.id}`)}
          emptyTitle="No payments yet"
          emptyDescription="Money for an order shows up here, whether it came by cash, QR or courier."
          extraFilters={<Select value={status} onChange={(e) => setStatus(e.target.value)} options={STATUS_OPTIONS} placeholder="All statuses" className="w-44" />}
          columns={[
            { key: "sales_order_number", header: "Order", render: (p) => <span className="font-medium text-slate-900">{p.sales_order_number}</span> },
            { key: "amount_due", header: "To pay", numeric: true, render: (p) => formatMoney(p.amount_due, p.currency) },
            { key: "amount_paid", header: "Paid", numeric: true, render: (p) => formatMoney(p.amount_paid, p.currency) },
            { key: "remaining_amount", header: "Still to pay", numeric: true, render: (p) => (Number(p.remaining_amount) > 0 ? <span className="font-medium text-slate-900">{formatMoney(p.remaining_amount, p.currency)}</span> : <span className="text-slate-500">Nothing</span>) },
            { key: "status", header: "Status", render: (p) => <StatusBadge value={p.status} /> },
            { key: "created_at", header: "Date", render: (p) => formatDate(p.created_at) },
          ]}
        />
      )}

      {tab === "methods" && (
        <Can code={PERMISSIONS.paymentMethodAdmin.view} fallback={<p className="text-sm text-slate-500">You don&rsquo;t have access to this.</p>}>
          <PaymentMethodsPanel />
        </Can>
      )}
    </div>
  );
}
