import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { useState } from "react";

import { payoutsApi } from "@/api/services/cash";
import { ResourceListPage } from "@/components/patterns/ResourceListPage";
import { Alert } from "@/components/ui/Alert";
import { Button } from "@/components/ui/Button";
import { Card, CardBody, CardHeader } from "@/components/ui/Card";
import { Input } from "@/components/ui/Field";
import { Modal } from "@/components/ui/Modal";
import { useToast } from "@/components/ui/ToastProvider";
import type { Payout, ShopDue } from "@/types/cash";
import { friendlyErrorMessage } from "@/utils/apiError";
import { formatDate, formatMoney } from "@/utils/format";
import { today } from "@/utils/money";

/** What the platform holds for each shop, and a note of each transfer made. */
export function PayShops() {
  const [paying, setPaying] = useState<ShopDue | null>(null);
  const { data, error } = useQuery({ queryKey: ["courier-payouts-due"], queryFn: payoutsApi.due });
  return (
    <>
      <Card>
        <CardHeader title="To pay" description="Cash the couriers paid over, less their fees, not yet passed on." />
        <CardBody>
          {error && <Alert variant="danger">{friendlyErrorMessage(error)}</Alert>}
          {data?.length === 0 && <p className="py-4 text-center text-sm text-slate-500">Every shop has been paid.</p>}
          <ul className="divide-y divide-slate-100 text-sm text-slate-700">
            {data?.map((s) => (
              <li key={s.shop} className="flex flex-wrap items-center justify-between gap-3 py-3">
                <span>
                  <span className="font-medium text-slate-900">{s.shop_name}</span>
                  <span className="block text-xs text-slate-500">
                    {s.parcels} {s.parcels === 1 ? "parcel" : "parcels"} since {formatDate(s.since)}: {formatMoney(s.received)} less {formatMoney(s.fees)}
                  </span>
                </span>
                <span className="flex items-center gap-3">
                  <strong className="text-slate-900">{formatMoney(s.amount)}</strong>
                  {Number(s.amount) > 0 ? (
                    <Button size="sm" onClick={() => setPaying(s)}>
                      I paid them
                    </Button>
                  ) : (
                    <span className="text-xs text-slate-500">Their fees are more: it comes off the next payment.</span>
                  )}
                </span>
              </li>
            ))}
          </ul>
        </CardBody>
      </Card>
      <h2 className="mt-2 text-sm font-semibold text-slate-900">Paid</h2>
      <ResourceListPage<Payout>
        queryKey="courier-payouts"
        listFn={payoutsApi.list}
        rowKey={(p) => p.id}
        emptyTitle="No shop has been paid yet"
        columns={[
          { key: "shop", header: "Shop", render: (p) => <span className="font-medium text-slate-900">{p.shop_name}</span> },
          { key: "paid_on", header: "Paid on", render: (p) => formatDate(p.paid_on) },
          { key: "reference", header: "Transfer", render: (p) => p.reference },
          { key: "amount", header: "Amount", numeric: true, render: (p) => formatMoney(p.amount) },
        ]}
      />
      {paying && <PayForm due={paying} onClose={() => setPaying(null)} />}
    </>
  );
}

function PayForm({ due, onClose }: { due: ShopDue; onClose: () => void }) {
  const queryClient = useQueryClient();
  const { push } = useToast();
  const [reference, setReference] = useState("");
  const [paidOn, setPaidOn] = useState(today);
  const pay = useMutation({
    mutationFn: () => payoutsApi.pay({ shop: due.shop, amount: due.amount, paid_on: paidOn, reference: reference.trim() }),
    onSuccess: () => push({ variant: "success", title: `${due.shop_name} is paid` }),
    onError: (err) => push({ variant: "error", title: "Nothing was recorded", description: friendlyErrorMessage(err) }),
    onSettled: () => {
      onClose();
      void queryClient.invalidateQueries({ predicate: (q) => String(q.queryKey[0]).startsWith("courier-") });
    },
  });
  return (
    <Modal
      open
      onClose={onClose}
      title={`${due.shop_name}: ${formatMoney(due.amount)}`}
      description="This only writes it down. Make the transfer in your bank first."
      footer={
        <Button form="pay-shop" type="submit" loading={pay.isPending}>
          Record the payment
        </Button>
      }
    >
      <form
        id="pay-shop"
        className="grid gap-4 sm:grid-cols-2"
        onSubmit={(e) => {
          e.preventDefault();
          pay.mutate();
        }}
      >
        <Input label="Bank transfer number" required maxLength={80} value={reference} onChange={(e) => setReference(e.target.value)} />
        <Input label="Paid on" required type="date" max={today()} value={paidOn} onChange={(e) => setPaidOn(e.target.value)} />
      </form>
    </Modal>
  );
}
