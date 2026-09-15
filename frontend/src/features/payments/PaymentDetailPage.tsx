import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { useState } from "react";
import { useParams } from "react-router-dom";

import { paymentMethodsApi, paymentProvidersApi, paymentsApi } from "@/api/services/payments";
import { Badge } from "@/components/ui/Badge";
import { Button } from "@/components/ui/Button";
import { Card, CardBody, CardHeader } from "@/components/ui/Card";
import { ConfirmDialog } from "@/components/ui/ConfirmDialog";
import { Input, Select } from "@/components/ui/Field";
import { Modal } from "@/components/ui/Modal";
import { FullPageSpinner } from "@/components/layout/FullPageSpinner";
import { PageHeader } from "@/components/layout/PageHeader";
import { useToast } from "@/components/ui/ToastProvider";
import { Can } from "@/permissions/Can";
import { PERMISSIONS } from "@/constants/permissions";
import { friendlyErrorMessage } from "@/utils/apiError";
import { formatDateTime, formatMoney } from "@/utils/format";
import { statusVariant } from "@/utils/statusVariant";

export function PaymentDetailPage() {
  const { id } = useParams();
  const queryClient = useQueryClient();
  const { push } = useToast();
  const [processOpen, setProcessOpen] = useState(false);
  const [refundOpen, setRefundOpen] = useState(false);
  const [cancelling, setCancelling] = useState(false);

  const { data: payment, isLoading } = useQuery({ queryKey: ["payments", id], queryFn: () => paymentsApi.get(id!) });

  const invalidate = () => {
    void queryClient.invalidateQueries({ queryKey: ["payments", id] });
    void queryClient.invalidateQueries({ queryKey: ["payments"] });
  };

  const cancel = useMutation({
    mutationFn: () => paymentsApi.cancel(id!),
    onSuccess: () => {
      invalidate();
      push({ variant: "success", title: "Payment cancelled" });
      setCancelling(false);
    },
    onError: (err) => push({ variant: "error", title: "Couldn't cancel payment", description: friendlyErrorMessage(err) }),
  });

  if (isLoading || !payment) return <FullPageSpinner />;

  const canProcess = Number(payment.remaining_amount) > 0 && !["cancelled"].includes(payment.status);
  const canRefund = Number(payment.refundable_amount) > 0;
  const canCancel = Number(payment.amount_paid) === 0 && payment.status !== "cancelled";

  return (
    <div className="flex flex-col gap-4">
      <PageHeader
        title={`Payment — ${payment.sales_order_number}`}
        breadcrumbs={[{ label: "Payments", to: "/app/payments" }, { label: payment.sales_order_number }]}
        action={
          <div className="flex items-center gap-2">
            <Badge status={statusVariant(payment.status)}>{payment.status.replace(/_/g, " ")}</Badge>
            {canProcess && (
              <Can code={PERMISSIONS.payment.process}>
                <Button onClick={() => setProcessOpen(true)}>Record Payment</Button>
              </Can>
            )}
            {canRefund && (
              <Can code={PERMISSIONS.payment.refund}>
                <Button variant="outline" onClick={() => setRefundOpen(true)}>Refund</Button>
              </Can>
            )}
            {canCancel && (
              <Can code={PERMISSIONS.payment.cancel}>
                <Button variant="danger" onClick={() => setCancelling(true)}>Cancel</Button>
              </Can>
            )}
          </div>
        }
      />

      <Card>
        <CardBody className="grid grid-cols-2 gap-4 sm:grid-cols-4">
          <Field label="Amount Due" value={formatMoney(payment.amount_due, payment.currency)} />
          <Field label="Paid" value={formatMoney(payment.amount_paid, payment.currency)} />
          <Field label="Remaining" value={formatMoney(payment.remaining_amount, payment.currency)} />
          <Field label="Refunded" value={formatMoney(payment.amount_refunded, payment.currency)} />
        </CardBody>
      </Card>

      <Card>
        <CardHeader title="Transaction History" />
        <CardBody>
          {!payment.transactions?.length ? (
            <p className="py-6 text-center text-sm text-slate-500">No transactions recorded yet.</p>
          ) : (
            <table className="w-full text-left text-sm">
              <thead className="text-xs uppercase text-slate-400">
                <tr>
                  <th className="py-1.5">Transaction #</th>
                  <th className="py-1.5">Type</th>
                  <th className="py-1.5">Method</th>
                  <th className="py-1.5">Amount</th>
                  <th className="py-1.5">Status</th>
                  <th className="py-1.5">Date</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100">
                {payment.transactions.map((t) => (
                  <tr key={t.id}>
                    <td className="py-1.5 font-medium text-slate-900">{t.transaction_number}</td>
                    <td className="py-1.5 capitalize">{t.transaction_type.toLowerCase()}</td>
                    <td className="py-1.5">{t.payment_method_name}</td>
                    <td className="py-1.5">{formatMoney(t.amount, t.currency)}</td>
                    <td className="py-1.5"><Badge status={statusVariant(t.status)}>{t.status}</Badge></td>
                    <td className="py-1.5">{formatDateTime(t.initiated_at)}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          )}
        </CardBody>
      </Card>

      {processOpen && (
        <ProcessPaymentModal
          paymentId={payment.id}
          maxAmount={payment.remaining_amount}
          currency={payment.currency}
          onClose={() => setProcessOpen(false)}
          onDone={() => {
            invalidate();
            setProcessOpen(false);
          }}
        />
      )}

      {refundOpen && (
        <RefundModal
          paymentId={payment.id}
          transactions={payment.transactions ?? []}
          maxAmount={payment.refundable_amount}
          onClose={() => setRefundOpen(false)}
          onDone={() => {
            invalidate();
            setRefundOpen(false);
          }}
        />
      )}

      <ConfirmDialog
        open={cancelling}
        title="Cancel this payment?"
        description="Only possible before any amount has been paid."
        confirmLabel="Cancel Payment"
        loading={cancel.isPending}
        onCancel={() => setCancelling(false)}
        onConfirm={() => cancel.mutate()}
      />
    </div>
  );
}

function ProcessPaymentModal({
  paymentId,
  maxAmount,
  currency,
  onClose,
  onDone,
}: {
  paymentId: string;
  maxAmount: string;
  currency: string;
  onClose: () => void;
  onDone: () => void;
}) {
  const { push } = useToast();
  const { data: methods } = useQuery({ queryKey: ["payment-methods", "active"], queryFn: () => paymentMethodsApi.list({ is_active: true, page_size: 100 }) });
  const { data: providers } = useQuery({ queryKey: ["payment-providers", "active"], queryFn: () => paymentProvidersApi.list({ page_size: 100 }) });

  const [methodId, setMethodId] = useState("");
  const [providerId, setProviderId] = useState("");
  const [amount, setAmount] = useState(maxAmount);
  const [tendered, setTendered] = useState("");

  const requiresProvider = methods?.results.find((m) => m.id === methodId)?.requires_provider;

  const mutation = useMutation({
    mutationFn: () =>
      paymentsApi.process(paymentId, {
        payment_method_id: methodId,
        amount,
        amount_tendered: tendered || undefined,
        provider_id: providerId || undefined,
      }),
    onSuccess: () => {
      push({ variant: "success", title: "Payment recorded" });
      onDone();
    },
    onError: (err) => push({ variant: "error", title: "Couldn't record payment", description: friendlyErrorMessage(err) }),
  });

  const change = tendered && Number(tendered) > Number(amount) ? Number(tendered) - Number(amount) : 0;

  return (
    <Modal
      open
      onClose={onClose}
      title="Record Payment"
      footer={
        <>
          <Button variant="outline" onClick={onClose}>Cancel</Button>
          <Button disabled={!methodId || Number(amount) <= 0} loading={mutation.isPending} onClick={() => mutation.mutate()}>
            Confirm Payment
          </Button>
        </>
      }
    >
      <div className="flex flex-col gap-4">
        <Select
          label="Payment Method"
          required
          placeholder="Select method"
          value={methodId}
          onChange={(e) => setMethodId(e.target.value)}
          options={(methods?.results ?? []).map((m) => ({ value: m.id, label: m.name }))}
        />
        {requiresProvider && (
          <Select
            label="Provider"
            required
            placeholder="Select provider"
            value={providerId}
            onChange={(e) => setProviderId(e.target.value)}
            options={(providers?.results ?? []).map((p) => ({ value: p.id, label: p.name }))}
          />
        )}
        <Input label="Amount" type="number" step="0.01" required value={amount} onChange={(e) => setAmount(e.target.value)} hint={`Remaining: ${formatMoney(maxAmount, currency)}`} />
        <Input label="Amount Tendered" type="number" step="0.01" placeholder="Optional -- for cash change" value={tendered} onChange={(e) => setTendered(e.target.value)} />
        {change > 0 && <p className="text-sm font-medium text-slate-700">Change due: {formatMoney(change, currency)}</p>}
      </div>
    </Modal>
  );
}

function RefundModal({
  paymentId,
  transactions,
  maxAmount,
  onClose,
  onDone,
}: {
  paymentId: string;
  transactions: { id: string; transaction_number: string; amount: string; transaction_type: string; status: string }[];
  maxAmount: string;
  onClose: () => void;
  onDone: () => void;
}) {
  const { push } = useToast();
  const refundableTransactions = transactions.filter((t) => t.transaction_type.toLowerCase() === "payment" && t.status === "completed");
  const [transactionId, setTransactionId] = useState("");
  const [amount, setAmount] = useState(maxAmount);
  const [reason, setReason] = useState("");

  const mutation = useMutation({
    mutationFn: () => paymentsApi.refund(paymentId, { transaction_id: transactionId, amount, reason }),
    onSuccess: () => {
      push({ variant: "success", title: "Refund processed" });
      onDone();
    },
    onError: (err) => push({ variant: "error", title: "Couldn't process refund", description: friendlyErrorMessage(err) }),
  });

  return (
    <Modal
      open
      onClose={onClose}
      title="Issue Refund"
      footer={
        <>
          <Button variant="outline" onClick={onClose}>Cancel</Button>
          <Button variant="danger" disabled={!transactionId || Number(amount) <= 0} loading={mutation.isPending} onClick={() => mutation.mutate()}>
            Confirm Refund
          </Button>
        </>
      }
    >
      <div className="flex flex-col gap-4">
        <Select
          label="Original Transaction"
          required
          placeholder="Select transaction"
          value={transactionId}
          onChange={(e) => setTransactionId(e.target.value)}
          options={refundableTransactions.map((t) => ({ value: t.id, label: `${t.transaction_number} — ${formatMoney(t.amount)}` }))}
        />
        <Input label="Refund Amount" type="number" step="0.01" required value={amount} onChange={(e) => setAmount(e.target.value)} hint={`Refundable: ${formatMoney(maxAmount)}`} />
        <Input label="Reason" value={reason} onChange={(e) => setReason(e.target.value)} />
      </div>
    </Modal>
  );
}

function Field({ label, value }: { label: string; value: string }) {
  return (
    <div>
      <p className="text-xs uppercase tracking-wide text-slate-400">{label}</p>
      <p className="text-sm text-slate-800">{value}</p>
    </div>
  );
}
