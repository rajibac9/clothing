import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { ExternalLink, RefreshCw, Truck } from "lucide-react";
import { useRef, useState } from "react";

import { shipmentsApi } from "@/api/services/shipping";
import { Alert } from "@/components/ui/Alert";
import { Badge } from "@/components/ui/Badge";
import { Button } from "@/components/ui/Button";
import { Input, Select } from "@/components/ui/Field";
import { Switch } from "@/components/ui/Switch";
import { useToast } from "@/components/ui/ToastProvider";
import { PERMISSIONS } from "@/constants/permissions";
import { Can } from "@/permissions/Can";
import { useCan } from "@/permissions/useCan";
import type { Shipment, ShipmentOptions, ShipmentState } from "@/types/shipping";
import { friendlyErrorMessage } from "@/utils/apiError";
import { formatDateTime, formatMoney } from "@/utils/format";
import { BranchField } from "./BranchField";
import { PARCEL, useBranches } from "./shipping";

const OVER: ShipmentState[] = ["returned", "cancelled", "failed"];

/** Sending one order with a courier, and following it. The same on every page that shows an order. */
export function ShipmentPanel({ salesOrderId, onChange }: { salesOrderId: string; onChange?: () => void }) {
  const queryClient = useQueryClient();
  const canSend = useCan().can(PERMISSIONS.fulfillment.create);
  const key = ["shipments", salesOrderId];
  const { data: parcels, error } = useQuery({
    queryKey: key,
    queryFn: () => shipmentsApi.ofOrder(salesOrderId),
    refetchInterval: (q) => (q.state.data?.[0]?.state === "booking" ? 5_000 : false),
  });
  const latest = parcels?.[0];
  const free = Boolean(parcels) && (!latest || OVER.includes(latest.state));
  const { data: options, error: optionsError } = useQuery({
    queryKey: ["shipment-options", salesOrderId],
    queryFn: () => shipmentsApi.options(salesOrderId),
    enabled: free && canSend,
    staleTime: 0,
  });
  const changed = () => {
    void queryClient.invalidateQueries({ queryKey: key });
    void queryClient.invalidateQueries({ queryKey: ["shipment-options", salesOrderId] });
    onChange?.();
  };

  if (error || optionsError) return <Alert variant="danger">{friendlyErrorMessage(error ?? optionsError)}</Alert>;
  if (!parcels) return <p className="text-sm text-slate-500">Looking for a parcel…</p>;
  return (
    <div className="flex flex-col gap-4 text-sm text-slate-700">
      {latest && <Parcel key={latest.id} parcel={latest} onChange={changed} />}
      {free && !canSend && !latest && <p>Not sent yet.</p>}
      {free && options && (options.problem ? !latest && <p>{options.problem}</p> : <SendForm key={parcels.length} salesOrderId={salesOrderId} options={options} onSent={changed} />)}
    </div>
  );
}

function Parcel({ parcel: p, onChange }: { parcel: Shipment; onChange: () => void }) {
  const { push } = useToast();
  const [number, setNumber] = useState("");
  const [asking, setAsking] = useState<"cancelled" | "absent" | null>(null);
  const act = useMutation({
    mutationFn: ({ run }: { run: () => Promise<Shipment>; said: string }) => run(),
    onSuccess: (_, { said }) => push({ variant: "success", title: said }),
    onError: (err) => push({ variant: "error", title: "Couldn't update the parcel", description: friendlyErrorMessage(err) }),
    onSettled: () => {
      setAsking(null);
      onChange();
    },
  });
  const go = (run: () => Promise<Shipment>, said: string) => act.mutate({ run, said });

  return (
    <section aria-label="Parcel" className="flex flex-col gap-3 rounded-xl border border-slate-200 px-4 py-3">
      <div className="flex flex-wrap items-center gap-2">
        <Truck className="h-4 w-4 text-slate-500" aria-hidden />
        <span className="font-medium text-slate-900">
          {p.courier_name} to {p.branch}
        </span>
        <Badge status={PARCEL[p.state].status}>{PARCEL[p.state].label}</Badge>
        {p.courier_status && <span className="text-slate-500">They say: {p.courier_status}</span>}
      </div>
      <p>
        {p.recipient.name}, {p.recipient.phone}, {p.recipient.area}, near {p.recipient.landmark}
      </p>
      <p>
        {p.courier_order_id && <>Their number {p.courier_order_id}. </>}
        Cash to collect {formatMoney(p.cod_amount)}.{p.charge && <> They charge {formatMoney(p.charge)}.</>}
        {p.delivered_at && <> Delivered {formatDateTime(p.delivered_at)}.</>}
      </p>
      {p.tracking_url && (
        <a href={p.tracking_url} target="_blank" rel="noopener noreferrer" className="inline-flex items-center gap-1.5 self-start font-medium text-brand-600 hover:underline">
          <ExternalLink className="h-4 w-4" aria-hidden /> Follow it at {p.courier_name}
        </a>
      )}
      {p.state === "failed" && p.problem && (
        <Alert variant="danger" title="Not booked">
          {p.problem}
        </Alert>
      )}
      {p.state === "returned" && <Alert variant="warning">When the pieces are back in the shop, record a return on the sales order so the stock is right.</Alert>}
      {p.state === "unsure" && (
        <Alert variant="warning" title="We don't know if they got it">
          {p.problem} {p.finds ? "Look for it first. If that finds nothing, open" : "Open"} {p.courier_name}&rsquo;s website and look for <strong>{p.reference}</strong>. Never send it again before
          you have looked.
        </Alert>
      )}
      {p.state === "unsure" && (
        <Can code={PERMISSIONS.fulfillment.create}>
          <div className="flex flex-wrap items-end gap-2">
            {p.finds && (
              <Button loading={act.isPending} onClick={() => go(() => shipmentsApi.check(p.id), "Found. They have it.")}>
                Look for it there
              </Button>
            )}
            <Input label="Their number for it" value={number} onChange={(e) => setNumber(e.target.value)} />
            <Button variant={p.finds ? "outline" : "primary"} disabled={!number.trim()} loading={act.isPending} onClick={() => go(() => shipmentsApi.settle(p.id, number.trim()), "Saved. We follow it from here.")}>
              It is there
            </Button>
            {asking === "absent" ? (
              <Button variant="danger" loading={act.isPending} onClick={() => go(() => shipmentsApi.settle(p.id, ""), "You can send it again.")}>
                Yes, I looked: not there
              </Button>
            ) : (
              <Button variant="outline" onClick={() => setAsking("absent")}>
                It is not there
              </Button>
            )}
          </div>
        </Can>
      )}
      {(p.state === "booked" || p.state === "moving") && (
        <div className="flex flex-wrap items-center gap-2">
          {p.state === "booked" && (
            <Can code={PERMISSIONS.fulfillment.post}>
              <Button loading={act.isPending} onClick={() => go(() => shipmentsApi.handOver(p.id), "Handed over. The stock is updated.")}>
                The rider has it
              </Button>
            </Can>
          )}
          <Button variant="outline" disabled={act.isPending} onClick={() => go(() => shipmentsApi.check(p.id), "Updated")}>
            <RefreshCw className="h-4 w-4" aria-hidden /> Ask where it is
          </Button>
          {p.state === "booked" && (
            <Can code={PERMISSIONS.fulfillment.cancel}>
              {asking === "cancelled" ? (
                <Button variant="danger" loading={act.isPending} onClick={() => go(() => shipmentsApi.cancelled(p.id), p.cancels ? `Cancelled with ${p.courier_name}` : "Marked as cancelled")}>
                  {p.cancels ? "Yes, cancel the parcel" : `Yes, ${p.courier_name} cancelled it`}
                </Button>
              ) : (
                <Button variant="ghost" onClick={() => setAsking("cancelled")}>
                  {p.cancels ? "Cancel the parcel" : "Cancelled with them"}
                </Button>
              )}
            </Can>
          )}
        </div>
      )}
      {asking === "cancelled" && (
        <p className="text-slate-500">
          {p.cancels ? `${p.courier_name} is told not to take it. The order stays, and you can send it again.` : `This only records it here. Cancel it with ${p.courier_name} first, or a rider still comes.`}
        </p>
      )}
    </section>
  );
}

function SendForm({ salesOrderId, options, onSent }: { salesOrderId: string; options: ShipmentOptions; onSent: () => void }) {
  const { push } = useToast();
  const best = (code?: string) => options.couriers.find((c) => c.courier === code)?.suggestions.find((s) => s.sure)?.name ?? "";
  // the courier whose branch we are sure of, else the first
  const first = options.couriers.find((c) => best(c.courier)) ?? options.couriers[0];
  const [form, setForm] = useState({
    courier: first?.courier ?? ("pickndrop" as const),
    branch: best(first?.courier),
    name: options.name,
    phone: options.phone,
    area: options.area,
    landmark: options.landmark,
    weight_kg: "1",
    express: false,
    instruction: options.instruction,
  });
  const set = (changes: Partial<typeof form>) => setForm((f) => ({ ...f, ...changes }));
  const courier = options.couriers.find((c) => c.courier === form.courier);
  const { data: branches } = useBranches(form.courier, Boolean(courier));
  const branch = branches?.find((b) => b.name === form.branch);
  const sending = useRef(false); // two quick clicks both come before the button is disabled
  const send = useMutation({
    mutationFn: () => shipmentsApi.send({ ...form, express: form.express && Boolean(courier?.express), sales_order: salesOrderId }),
    onSuccess: (p) =>
      p.state === "booked"
        ? push({ variant: "success", title: `Booked with ${p.courier_name}` })
        : push({ variant: "error", title: p.state === "failed" ? `${p.courier_name} refused it` : "Look at the parcel before you do anything", description: p.problem }),
    onError: (err) => push({ variant: "error", title: "Not sent", description: friendlyErrorMessage(err) }),
    onSettled: () => {
      sending.current = false;
      onSent();
    },
  });

  if (!courier) return <p>No courier is set up for this shop yet. See E-commerce, Couriers.</p>;
  return (
    <form
      aria-label="Send with a courier"
      className="flex flex-col gap-4 rounded-xl border border-slate-200 px-4 py-4"
      onSubmit={(e) => {
        e.preventDefault();
        if (!branch || sending.current) return;
        sending.current = true;
        send.mutate();
      }}
    >
      {!options.live && <Alert variant="info">Real deliveries are switched off on this server, so nothing can be booked.</Alert>}
      {options.couriers.length > 1 && (
        <Select
          label="Courier"
          value={form.courier}
          options={options.couriers.map((c) => ({ value: c.courier, label: c.name }))}
          onChange={(e) => set({ courier: e.target.value as typeof form.courier, branch: best(e.target.value) })}
        />
      )}
      <div className="flex flex-col gap-2">
        <BranchField courier={form.courier} value={form.branch} onChange={(v) => set({ branch: v })} label={`${courier.name} branch`} />
        {courier.suggestions.length > 0 && (
          <div className="flex flex-wrap gap-2" role="group" aria-label="Branches that may fit">
            {courier.suggestions.map((s) => (
              <button
                key={s.name}
                type="button"
                aria-pressed={s.name === form.branch}
                onClick={() => set({ branch: s.name })}
                className="rounded-lg border border-slate-300 px-3 py-1.5 text-left hover:bg-slate-50 aria-pressed:border-brand-600 aria-pressed:bg-brand-50"
              >
                <span className="font-medium text-slate-900">{s.name}</span> <span className="text-slate-600">{s.why}</span>
              </button>
            ))}
          </div>
        )}
        {branch?.usual_fee != null && (
          <p className="text-slate-600">
            Usually about {formatMoney(String(branch.usual_fee))} to {branch.name}. The shopper paid {formatMoney(options.charged_to_shopper)} for delivery.
          </p>
        )}
      </div>
      <div className="grid gap-4 sm:grid-cols-2">
        <Input label="Name" required maxLength={150} value={form.name} onChange={(e) => set({ name: e.target.value })} />
        <Input label="Mobile" required inputMode="tel" value={form.phone} onChange={(e) => set({ phone: e.target.value })} />
        <Input label="Area" required maxLength={160} value={form.area} onChange={(e) => set({ area: e.target.value })} />
        <Input label="Landmark" required maxLength={200} value={form.landmark} onChange={(e) => set({ landmark: e.target.value })} />
        <Input label="Weight in kg" required type="number" min="0.1" max="50" step="0.1" value={form.weight_kg} onChange={(e) => set({ weight_kg: e.target.value })} />
        <Input label="Note for the rider" maxLength={255} value={form.instruction} onChange={(e) => set({ instruction: e.target.value })} />
      </div>
      {options.pin && <p className="text-slate-600">The shopper pinned their door. {form.courier === "pickndrop" ? "Pick & Drop gets the exact spot, and the link is in the note." : "Leave the map link in the note, so the rider finds it."}</p>}
      {courier.express && <Switch label="Express" description="Costs more" checked={form.express} onChange={(v) => set({ express: v })} />}
      <div className="flex flex-wrap items-center justify-between gap-3">
        <p>
          {Number(options.cod_amount) > 0 ? (
            <>
              The rider collects <strong className="text-slate-900">{formatMoney(options.cod_amount)}</strong>
            </>
          ) : (
            "Already paid: the rider collects nothing"
          )}
        </p>
        <Button type="submit" loading={send.isPending} disabled={!branch || !options.live}>
          Book with {courier.name}
        </Button>
      </div>
    </form>
  );
}
