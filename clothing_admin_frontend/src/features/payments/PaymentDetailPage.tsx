import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { useState } from "react";
import { Link, useParams } from "react-router-dom";

import { paymentMethodsApi, paymentProvidersApi, paymentsApi } from "@/api/services/payments";
import { Button } from "@/components/ui/Button";
import { Card, CardBody, CardHeader } from "@/components/ui/Card";
import { Figure, Figures } from "@/components/ui/Figures";
import { MoreMenu } from "@/components/ui/MoreMenu";
import { ConfirmDialog } from "@/components/ui/ConfirmDialog";
import { Input, Select } from "@/components/ui/Field";
import { Modal } from "@/components/ui/Modal";
import { FullPageSpinner } from "@/components/layout/FullPageSpinner";
import { PageHeader } from "@/components/layout/PageHeader";
import { StatusBadge } from "@/components/ui/StatusBadge";
import { useToast } from "@/components/ui/ToastProvider";
import { NoneYet } from "@/components/ui/NoneYet";
import { Can } from "@/permissions/Can";
import { useCan } from "@/permissions/useCan";
import { PERMISSIONS } from "@/constants/permissions";
import { friendlyErrorMessage } from "@/utils/apiError";
import { formatDateTime, formatMoney } from "@/utils/format";

export function PaymentDetailPage() {
  const { id } = useParams();
  const queryClient = useQueryClient();
  const { push } = useToast();
  const { can } = useCan();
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
        title={`Payment for ${payment.sales_order_number}`}
        breadcrumbs={[{ label: "Payments", to: "/app/payments" }, { label: payment.sales_order_number }]}
        action={
          <div className="flex flex-wrap items-center gap-2">
            <StatusBadge value={payment.status} />
            {canProcess && (
              <Can code={PERMISSIONS.payment.process}>
                <Button onClick={() => setProcessOpen(true)}>Record payment</Button>
              </Can>
            )}
            {canRefund && (
              <Can code={PERMISSIONS.payment.refund}>
                <Button variant="outline" onClick={() => setRefundOpen(true)}>Refund</Button>
              </Can>
            )}
            <MoreMenu actions={[canCancel && can(PERMISSIONS.payment.cancel) && { label: "Cancel payment", danger: true, onClick: () => setCancelling(true) }]} />
          </div>
        }
      />

      <Figures className="lg:grid-cols-4">
        <Figure label="To pay" value={formatMoney(payment.amount_due, payment.currency)} />
        <Figure label="Paid" value={formatMoney(payment.amount_paid, payment.currency)} />
        <Figure label="Still to come" value={formatMoney(payment.remaining_amount, payment.currency)} warn={canProcess} />
        <Figure label="Given back" value={formatMoney(payment.amount_refunded, payment.currency)} />
      </Figures>

      <Card>
        <CardHeader
          title="Every payment"
          action={
            <Link to={`/app/sales/${payment.sales_order_id}`} className="text-sm font-medium text-brand-600 hover:underline">
              Open the order
            </Link>
          }
        />
        <CardBody tabIndex={0} role="region" aria-label="Transactions">
          {!payment.transactions?.length ? (
            <NoneYet>Nothing paid yet.</NoneYet>
          ) : (
            <table className="w-full text-left text-sm">
              <thead className="border-b border-slate-200 text-[13px] text-slate-500 [&_th]:font-medium">
                <tr>
                  <th className="py-2.5">Number</th>
                  <th className="py-2.5">Type</th>
                  <th className="py-2.5">Method</th>
                  <th className="py-2.5 pr-6 text-right">Amount</th>
                  <th className="py-2.5">Status</th>
                  <th className="py-2.5">Date</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100">
                {payment.transactions.map((t) => (
                  <tr key={t.id}>
                    <td className="py-2.5 text-slate-500">{t.transaction_number}</td>
                    <td className="py-2.5 capitalize">{t.transaction_type.toLowerCase()}</td>
                    <td className="py-2.5">{t.payment_method_name}</td>
                    <td className="py-2.5 pr-6 text-right font-medium text-slate-900">{formatMoney(t.amount, t.currency)}</td>
                    <td className="py-2.5"><StatusBadge value={t.status} /></td>
                    <td className="py-2.5">{formatDateTime(t.initiated_at)}</td>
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
        confirmLabel="Cancel the payment"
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

  const method = methods?.results.find((m) => m.id === methodId);
  const requiresProvider = method?.requires_provider;
  const byCash = method?.method_type === "cash";

  const mutation = useMutation({
    mutationFn: () =>
      paymentsApi.process(paymentId, {
        payment_method_id: methodId,
        amount,
        amount_tendered: (byCash && tendered) || undefined,
        provider_id: providerId || undefined,
      }),
    onSuccess: () => {
      push({ variant: "success", title: "Payment recorded" });
      onDone();
    },
    onError: (err) => push({ variant: "error", title: "Couldn't record the payment", description: friendlyErrorMessage(err) }),
  });

  const change = tendered && Number(tendered) > Number(amount) ? Number(tendered) - Number(amount) : 0;

  return (
    <Modal
      open
      onClose={onClose}
      title="Record a payment"
      footer={
        <>
          <Button variant="outline" onClick={onClose}>Cancel</Button>
          <Button disabled={!methodId || Number(amount) <= 0} loading={mutation.isPending} onClick={() => mutation.mutate()}>
            Confirm payment
          </Button>
        </>
      }
    >
      <div className="flex flex-col gap-4">
        <Select
          label="Payment method"
          required
          placeholder="How did they pay?"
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
        <Input label="Amount" type="number" step="0.01" required value={amount} onChange={(e) => setAmount(e.target.value)} hint={`${formatMoney(maxAmount, currency)} is still to pay`} />
        {byCash && <Input label="Cash they gave you" type="number" min="0" step="0.01" hint={change > 0 ? `Give back ${formatMoney(change, currency)}` : "Fill this in to see the change to give back"} value={tendered} onChange={(e) => setTendered(e.target.value)} />}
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
  const [transactionId, setTransactionId] = useState(refundableTransactions.length === 1 ? refundableTransactions[0].id : "");
  const [amount, setAmount] = useState(maxAmount);
  const [reason, setReason] = useState("");

  const mutation = useMutation({
    mutationFn: () => paymentsApi.refund(paymentId, { transaction_id: transactionId, amount, reason }),
    onSuccess: () => {
      push({ variant: "success", title: "Money given back" });
      onDone();
    },
    onError: (err) => push({ variant: "error", title: "Couldn't give it back", description: friendlyErrorMessage(err) }),
  });

  return (
    <Modal
      open
      onClose={onClose}
      title="Give money back"
      footer={
        <>
          <Button variant="outline" onClick={onClose}>Cancel</Button>
          <Button variant="danger" disabled={!transactionId || Number(amount) <= 0} loading={mutation.isPending} onClick={() => mutation.mutate()}>
            Give it back
          </Button>
        </>
      }
    >
      <div className="flex flex-col gap-4">
        <Select
          label="From which payment"
          required
          placeholder="Choose a payment"
          value={transactionId}
          onChange={(e) => setTransactionId(e.target.value)}
          options={refundableTransactions.map((t) => ({ value: t.id, label: `${formatMoney(t.amount)}, ${t.transaction_number}` }))}
        />
        <Input label="Amount" type="number" step="0.01" required value={amount} onChange={(e) => setAmount(e.target.value)} hint={`Up to ${formatMoney(maxAmount)}`} />
        <Input label="Reason" value={reason} onChange={(e) => setReason(e.target.value)} />
      </div>
    </Modal>
  );
}
