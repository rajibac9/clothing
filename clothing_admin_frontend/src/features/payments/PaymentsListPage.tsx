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
import { PaymentProvidersPanel } from "./PaymentProvidersPanel";

const STATUS_OPTIONS = [
  { value: "pending", label: "Pending" },
  { value: "partially_paid", label: "Partially Paid" },
  { value: "paid", label: "Paid" },
  { value: "overpaid", label: "Overpaid" },
  { value: "refunded", label: "Refunded" },
  { value: "cancelled", label: "Cancelled" },
];

/** Payments/Methods/Providers as one page with tabs (rather than three
 * separate sidebar entries) -- Methods/Providers are configuration a
 * handful of finance users touch rarely; the day-to-day surface is the
 * Payments list, so that's the default tab. */
export function PaymentsListPage() {
  const navigate = useNavigate();
  const [tab, setTab] = useUrlState("tab", "payments", "list");
  const [status, setStatus] = useUrlState("status");

  return (
    <div className="flex flex-col gap-4">
      <PageHeader title="Payments" description="Every payment collected against a sales order." />
      <Tabs
        items={[
          { key: "payments", label: "Payments" },
          { key: "methods", label: "Payment Methods" },
          { key: "providers", label: "Providers" },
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
          emptyDescription="Payments appear here once recorded against a sales order."
          extraFilters={<Select value={status} onChange={(e) => setStatus(e.target.value)} options={STATUS_OPTIONS} placeholder="All statuses" className="w-44" />}
          columns={[
            { key: "sales_order_number", header: "Order", render: (p) => <span className="font-medium text-slate-900">{p.sales_order_number}</span> },
            { key: "amount_due", header: "Due", numeric: true, render: (p) => formatMoney(p.amount_due, p.currency) },
            { key: "amount_paid", header: "Paid", numeric: true, render: (p) => formatMoney(p.amount_paid, p.currency) },
            { key: "remaining_amount", header: "Remaining", numeric: true, render: (p) => formatMoney(p.remaining_amount, p.currency) },
            { key: "status", header: "Status", render: (p) => <StatusBadge value={p.status} /> },
            { key: "created_at", header: "Date", render: (p) => formatDate(p.created_at) },
          ]}
        />
      )}

      {tab === "methods" && (
        <Can code={PERMISSIONS.paymentMethodAdmin.view} fallback={<p className="text-sm text-slate-500">You don't have access to payment method configuration.</p>}>
          <PaymentMethodsPanel />
        </Can>
      )}

      {tab === "providers" && (
        <Can code={PERMISSIONS.paymentProvider.view} fallback={<p className="text-sm text-slate-500">You don't have access to payment provider configuration.</p>}>
          <PaymentProvidersPanel />
        </Can>
      )}
    </div>
  );
}
