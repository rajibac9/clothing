import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { useState } from "react";

import { statementsApi } from "@/api/services/cash";
import { Alert } from "@/components/ui/Alert";
import { Button } from "@/components/ui/Button";
import { Card, CardBody, CardHeader } from "@/components/ui/Card";
import { ConfirmDialog } from "@/components/ui/ConfirmDialog";
import { Input, Select, Textarea } from "@/components/ui/Field";
import { Switch } from "@/components/ui/Switch";
import { useToast } from "@/components/ui/ToastProvider";
import type { CashParcel, Shortfall } from "@/types/cash";
import type { CourierCode } from "@/types/shipping";
import { friendlyErrorMessage } from "@/utils/apiError";
import { formatDate, formatMoney } from "@/utils/format";
import { today } from "@/utils/money";
import { expected, named, problemOf, shortBy, SHORTFALLS, sums, toLines, type Line } from "./statement";

const COURIERS = [
  { value: "pickndrop", label: "Pick & Drop" },
  { value: "ncm", label: "Nepal Can Move" },
];
const SMALL = "h-9 w-28 rounded-lg border border-slate-300 bg-surface px-2 text-right text-sm";

/** One payment from a courier: tick the parcels it was for, and the orders are paid. */
export function StatementForm({ onDone }: { onDone: () => void }) {
  const queryClient = useQueryClient();
  const { push } = useToast();
  const [courier, setCourier] = useState<CourierCode>("pickndrop");
  const [onTheWay, setOnTheWay] = useState(false);
  const [reference, setReference] = useState("");
  const [paidOn, setPaidOn] = useState(today);
  const [note, setNote] = useState("");
  const [pasted, setPasted] = useState("");
  const [chosen, setChosen] = useState<Record<string, Line>>({});
  const [asking, setAsking] = useState(false);
  const { data, error } = useQuery({ queryKey: ["courier-statement-parcels", courier, onTheWay], queryFn: () => statementsApi.parcels(courier, onTheWay) });

  const parcels = data?.parcels ?? [];
  const ticked = parcels.filter((p) => chosen[p.id]);
  const total = sums(ticked.map((p) => chosen[p.id]));
  const wrong = ticked.some((p) => problemOf(p, chosen[p.id]));
  const tick = (rows: CashParcel[]) => setChosen((c) => ({ ...c, ...Object.fromEntries(rows.filter((p) => !c[p.id]).map((p) => [p.id, expected(p)])) }));
  const untick = (id: string) => setChosen((c) => Object.fromEntries(Object.entries(c).filter(([key]) => key !== id)));
  const change = (id: string, part: Partial<Line>) => setChosen((c) => ({ ...c, [id]: { ...c[id], ...part } }));

  const enter = useMutation({
    mutationFn: () => statementsApi.enter({ courier, reference: reference.trim(), paid_on: paidOn, note: note.trim(), lines: toLines(Object.fromEntries(ticked.map((p) => [p.id, chosen[p.id]]))) }),
    onSuccess: () => {
      push({ variant: "success", title: `${ticked.length} ${ticked.length === 1 ? "order is" : "orders are"} settled` });
      onDone();
    },
    onError: (err) => push({ variant: "error", title: "Nothing was recorded", description: friendlyErrorMessage(err) }),
    onSettled: () => {
      setAsking(false);
      void queryClient.invalidateQueries({ predicate: (q) => String(q.queryKey[0]).startsWith("courier-") });
    },
  });

  return (
    <form
      className="flex flex-col gap-4"
      onSubmit={(e) => {
        e.preventDefault();
        setAsking(true);
      }}
    >
      <Card>
        <CardHeader title="Their statement" description="One bank transfer from the courier. It can hold parcels of every shop." />
        <CardBody className="grid gap-4 sm:grid-cols-3">
          <Select
            label="Courier"
            options={COURIERS}
            value={courier}
            onChange={(e) => {
              setCourier(e.target.value as CourierCode);
              setChosen({});
            }}
          />
          <Input label="Statement or transfer number" required maxLength={80} value={reference} onChange={(e) => setReference(e.target.value)} />
          <Input label="Paid on" required type="date" max={today()} value={paidOn} onChange={(e) => setPaidOn(e.target.value)} />
          <div className="sm:col-span-2">
            <Textarea
              label="Paste their list"
              rows={3}
              placeholder="Copy the rows from their statement or sheet: the parcels named in it are ticked below."
              value={pasted}
              onChange={(e) => {
                setPasted(e.target.value);
                tick(named(e.target.value, parcels));
              }}
              hint={pasted.trim() ? `Parcels below that it names: ${named(pasted, parcels).length}.` : undefined}
            />
          </div>
          <Input label="Note" maxLength={300} value={note} onChange={(e) => setNote(e.target.value)} />
        </CardBody>
      </Card>

      <Card>
        <CardHeader title="What was it for?" description="Delivered parcels they have not paid for, and returned ones they charge for. Change an amount only where theirs differs." />
        <CardBody className="flex flex-col gap-3">
          <Switch label="Show parcels still on the way too" description="For one they paid for before it said delivered." checked={onTheWay} onChange={setOnTheWay} />
          {error && <Alert variant="danger">{friendlyErrorMessage(error)}</Alert>}
          {data?.more && <Alert variant="info">These are the oldest 1,000. The rest appear once these are settled.</Alert>}
          {data && parcels.length === 0 && <p className="py-6 text-center text-sm text-slate-500">They owe nothing and charge for nothing right now.</p>}
          {parcels.length > 0 && (
            <div className="overflow-x-auto">
              <table className="w-full min-w-[52rem] text-left text-sm text-slate-700">
                <thead className="border-b border-slate-200 text-xs text-slate-600">
                  <tr>
                    <th className="py-2 pr-2">
                      <input
                        type="checkbox"
                        className="h-4 w-4"
                        aria-label="All parcels"
                        checked={ticked.length === parcels.length}
                        onChange={(e) => (e.target.checked ? tick(parcels) : setChosen({}))}
                      />
                    </th>
                    <th className="py-2 pr-3 font-medium">Parcel</th>
                    <th className="py-2 pr-3 font-medium">Shop and order</th>
                    <th className="py-2 pr-3 font-medium">Delivered</th>
                    <th className="py-2 pr-3 text-right font-medium">Cash due</th>
                    <th className="py-2 pr-3 text-right font-medium">Received</th>
                    <th className="py-2 text-right font-medium">Their fee</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-100">
                  {parcels.map((p) => (
                    <Row key={p.id} parcel={p} line={chosen[p.id]} onTick={(on) => (on ? tick([p]) : untick(p.id))} onChange={(part) => change(p.id, part)} />
                  ))}
                </tbody>
              </table>
            </div>
          )}
          <div className="flex flex-wrap items-center justify-between gap-3 border-t border-slate-100 pt-3">
            <p className="text-sm text-slate-700" aria-live="polite">
              {ticked.length} ticked: {formatMoney(total.received)} less {formatMoney(total.fees)} in fees. They should have paid{" "}
              <strong className="text-slate-900">{formatMoney(total.net)}</strong>.
            </p>
            <Button type="submit" disabled={!ticked.length || wrong || !reference.trim()}>
              Check and record
            </Button>
          </div>
        </CardBody>
      </Card>
      <ConfirmDialog
        open={asking}
        title={`Did ${formatMoney(total.net)} arrive?`}
        description={`${ticked.length} ${ticked.length === 1 ? "order is" : "orders are"} marked as paid, and the fees go into each shop's expenses. This can't be undone.`}
        confirmLabel="Yes, record it"
        destructive={false}
        loading={enter.isPending}
        onConfirm={() => enter.mutate()}
        onCancel={() => setAsking(false)}
      />
    </form>
  );
}

function Row({ parcel: p, line, onTick, onChange }: { parcel: CashParcel; line?: Line; onTick: (on: boolean) => void; onChange: (part: Partial<Line>) => void }) {
  const problem = line && problemOf(p, line);
  const name = p.courier_order_id || p.reference;
  return (
    <tr className="align-top">
      <td className="py-2.5 pr-2">
        <input type="checkbox" className="h-4 w-4" aria-label={name} checked={Boolean(line)} onChange={(e) => onTick(e.target.checked)} />
      </td>
      <td className="py-2 pr-3">
        <span className="font-medium text-slate-900">{name}</span>
        <span className="block text-xs text-slate-500">{p.recipient_name}</span>
      </td>
      <td className="py-2 pr-3">
        {p.shop_name}
        <span className="block text-xs text-slate-500">{p.order_number}</span>
      </td>
      <td className="py-2 pr-3">{p.state === "returned" ? "Came back" : p.delivered_at ? formatDate(p.delivered_at) : "On the way"}</td>
      <td className="py-2 pr-3 text-right">{formatMoney(p.cash_due)}</td>
      <td className="py-2.5 pr-3 text-right">
        {line && <input aria-label={`Received for ${name}`} inputMode="decimal" className={SMALL} value={line.received} onChange={(e) => onChange({ received: e.target.value, shortfall: "" })} />}
        {line && shortBy(p, line) > 0 && (
          <select aria-label={`The rest of ${name}`} className="mt-1 h-9 w-full rounded-lg border border-slate-300 bg-surface px-2 text-sm" value={line.shortfall} onChange={(e) => onChange({ shortfall: e.target.value as Shortfall })}>
            <option value="">Where is the rest?</option>
            {SHORTFALLS.map((s) => (
              <option key={s.value} value={s.value}>
                {s.label}
              </option>
            ))}
          </select>
        )}
        {problem && <span className="mt-1 block text-xs text-danger-600">{problem}</span>}
      </td>
      <td className="py-2.5 text-right">{line && <input aria-label={`Fee for ${name}`} inputMode="decimal" className={SMALL} value={line.fee} onChange={(e) => onChange({ fee: e.target.value })} />}</td>
    </tr>
  );
}
