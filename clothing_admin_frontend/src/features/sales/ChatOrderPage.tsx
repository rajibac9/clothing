import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { Minus, Plus, Trash2 } from "lucide-react";
import { useId, useMemo, useState } from "react";
import { Link } from "react-router-dom";

import { chatOrdersApi } from "@/api/services/chatOrders";
import { FullPageSpinner } from "@/components/layout/FullPageSpinner";
import { PageHeader } from "@/components/layout/PageHeader";
import { ProductPicker } from "@/components/patterns/ProductPicker";
import { Alert } from "@/components/ui/Alert";
import { Button } from "@/components/ui/Button";
import { Card, CardBody, CardHeader } from "@/components/ui/Card";
import { Input, Select } from "@/components/ui/Field";
import { useToast } from "@/components/ui/ToastProvider";
import { PERMISSIONS } from "@/constants/permissions";
import { ShipmentPanel } from "@/features/shipping/ShipmentPanel";
import { useCan } from "@/permissions/useCan";
import type { ChatOrderForm, ChatOrderMade, PhoneLookup } from "@/types/chatOrders";
import { friendlyErrorMessage } from "@/utils/apiError";
import { cn } from "@/utils/cn";
import { formatMoney, formatRelative } from "@/utils/format";
import { paisa, rupees } from "@/utils/money";
import { EMPTY, feeOf, findPlaces, missing, mobile, places, toOrder, totals, type Draft, type Place } from "./chatOrder";

/** For somebody with a chat or a phone in the other hand: the phone number fills in what we know, one press makes the order. */
export function ChatOrderPage() {
  const { data, error } = useQuery({ queryKey: ["chat-order-form"], queryFn: chatOrdersApi.form, staleTime: 5 * 60_000 });
  const [made, setMade] = useState<ChatOrderMade | null>(null);
  const [round, setRound] = useState(0);
  if (error) return <Alert variant="danger">{friendlyErrorMessage(error)}</Alert>;
  if (!data) return <FullPageSpinner />;
  if (made) {
    return (
      <Made
        order={made}
        onNext={() => {
          setMade(null);
          setRound(round + 1);
        }}
      />
    );
  }
  return <OrderForm key={round} form={data} onMade={setMade} />;
}

function Made({ order, onNext }: { order: ChatOrderMade; onNext: () => void }) {
  return (
    <div className="mx-auto flex w-full max-w-3xl flex-col gap-4">
      <PageHeader title={`Order ${order.order_number}`} description={`${formatMoney(order.total_amount)}. The pieces are reserved.`} action={<Button onClick={onNext}>Next order</Button>} />
      <p className="text-sm">
        <Link to={`/app/sales/${order.id}`} className="font-medium text-brand-600 hover:underline">
          Open the sales order
        </Link>
      </p>
      <Card>
        <CardBody>
          <ShipmentPanel salesOrderId={order.id} onChange={() => undefined} />
        </CardBody>
      </Card>
    </div>
  );
}

function OrderForm({ form, onMade }: { form: ChatOrderForm; onMade: (order: ChatOrderMade) => void }) {
  const queryClient = useQueryClient();
  const { push } = useToast();
  const { can } = useCan();
  const [d, setDraft] = useState<Draft>(EMPTY);
  // One key for this form: pressing twice, or again after a lost answer, never makes two orders.
  const [requestKey] = useState(() => crypto.randomUUID());
  const set = (part: Partial<Draft>) => setDraft((was) => ({ ...was, ...part }));
  const all = useMemo(() => places(form), [form]);

  const phone = mobile(d.phone);
  const { data: known } = useQuery({ queryKey: ["chat-order-phone", phone], queryFn: () => chatOrdersApi.lookup(phone!), enabled: Boolean(phone) });
  const fillIn = (found: PhoneLookup) => {
    const place = all.find((p) => p.branch === found.address?.branch && p.area === found.address?.area);
    set({ name: found.customer?.name ?? d.name, ...(place && found.address ? { place, fee: "", tole: found.address.tole, landmark: found.address.landmark, collects: false } : {}) });
  };

  const create = useMutation({
    mutationFn: () => chatOrdersApi.create(toOrder(d, requestKey)),
    onSuccess: (order) => {
      void queryClient.invalidateQueries({ predicate: (q) => /^(sales-orders|chat-order-phone)/.test(String(q.queryKey[0])) });
      onMade(order);
    },
    onError: (err) => push({ variant: "error", title: "The order was not made", description: friendlyErrorMessage(err) }),
  });
  const problem = missing(d);
  const sums = totals(d);
  const item = (n: number, part: Partial<Draft["items"][number]>) => set({ items: d.items.map((i, at) => (at === n ? { ...i, ...part } : i)) });

  return (
    <form
      className="flex flex-col gap-4"
      // a barcode scanner ends with Enter: only the button makes the order
      onKeyDown={(e) => e.key === "Enter" && e.target instanceof HTMLInputElement && e.preventDefault()}
      onSubmit={(e) => {
        e.preventDefault();
        if (!problem) create.mutate();
      }}
    >
      <PageHeader title="Chat order" description="For WhatsApp, Instagram and phone orders. It is confirmed at once and its pieces are reserved." />
      <div className="grid items-start gap-4 lg:grid-cols-[minmax(0,3fr)_minmax(0,2fr)]">
        <div className="flex flex-col gap-4">
          <Card>
            <CardHeader title="Who" />
            <CardBody className="flex flex-col gap-4">
              <Choices label="Where did they order?" options={form.sources} value={d.source} onChange={(source) => set({ source })} />
              <div className="grid gap-4 sm:grid-cols-2">
                <Input label="Mobile number" required type="tel" autoComplete="off" autoFocus placeholder="98XXXXXXXX" value={d.phone} onChange={(e) => set({ phone: e.target.value })} />
                <Input label="Name" required maxLength={150} autoComplete="off" value={d.name} onChange={(e) => set({ name: e.target.value })} />
              </div>
              {phone && known && <Known found={known} onUse={() => fillIn(known)} />}
            </CardBody>
          </Card>
          <Card>
            <CardHeader title="Where it goes" />
            <CardBody className="flex flex-col gap-4">
              <Choices
                label="How do they get it?"
                options={[
                  { value: "send", label: "Send it" },
                  { value: "collect", label: "They collect it" },
                ]}
                value={d.collects ? "collect" : "send"}
                onChange={(v) => set({ collects: v === "collect" })}
              />
              {!d.collects && (
                <>
                  <PlaceField all={all} value={d.place} onChange={(place) => set({ place, fee: "" })} />
                  <div className="grid gap-4 sm:grid-cols-2">
                    <Input label="Street or tole" required maxLength={120} value={d.tole} onChange={(e) => set({ tole: e.target.value })} />
                    <Input label="Landmark" maxLength={160} hint="The rider looks for it." value={d.landmark} onChange={(e) => set({ landmark: e.target.value })} />
                  </div>
                </>
              )}
            </CardBody>
          </Card>
          <Card>
            <CardHeader title="What they want" description={`From ${form.warehouse}`} />
            <CardBody className="flex flex-col gap-3">
              {d.items.map((i, n) => (
                <div key={i.product.variant_id ?? i.product.id} role="group" aria-label={i.product.name} className="flex flex-wrap items-center gap-3 border-b border-slate-100 pb-3 text-sm">
                  <span className="min-w-40 flex-1">
                    <span className="font-medium text-slate-900">{i.product.name}</span>
                    <span className="block text-xs text-slate-500">{i.product.sku}</span>
                  </span>
                  <span className="flex items-center gap-1">
                    <Button type="button" size="sm" variant="outline" aria-label="One less" disabled={i.quantity === 1} onClick={() => item(n, { quantity: i.quantity - 1 })}>
                      <Minus className="h-3.5 w-3.5" />
                    </Button>
                    <span className="w-8 text-center font-medium" aria-live="polite">
                      {i.quantity}
                    </span>
                    <Button type="button" size="sm" variant="outline" aria-label="One more" onClick={() => item(n, { quantity: i.quantity + 1 })}>
                      <Plus className="h-3.5 w-3.5" />
                    </Button>
                  </span>
                  <input
                    aria-label="Price each"
                    inputMode="decimal"
                    className="h-9 w-28 rounded-lg border border-slate-300 bg-surface px-2 text-right disabled:bg-slate-100"
                    disabled={!can(PERMISSIONS.order.overridePrice)}
                    value={i.price}
                    onChange={(e) => item(n, { price: e.target.value })}
                  />
                  <Button type="button" size="sm" variant="ghost" aria-label={`Remove ${i.product.name}`} onClick={() => set({ items: d.items.filter((_, at) => at !== n) })}>
                    <Trash2 className="h-4 w-4" />
                  </Button>
                </div>
              ))}
              <ProductPicker
                key={d.items.length}
                label={d.items.length ? "Add another piece" : "Piece"}
                value={null}
                onChange={(product) => {
                  if (!product) return;
                  const at = d.items.findIndex((i) => i.product.id === product.id && i.product.variant_id === product.variant_id);
                  if (at >= 0) item(at, { quantity: d.items[at].quantity + 1 });
                  else set({ items: [...d.items, { product, quantity: 1, price: rupees(paisa(product.selling_price ?? "") ?? 0) }] });
                }}
              />
            </CardBody>
          </Card>
        </div>

        <Card className="lg:sticky lg:top-4">
          <CardHeader title="Money" />
          <CardBody className="flex flex-col gap-4">
            <div className="grid grid-cols-2 gap-4">
              {!d.collects && <Input label="Delivery fee" inputMode="decimal" placeholder={d.place?.fee || "0"} value={d.fee} onChange={(e) => set({ fee: e.target.value })} />}
              <Input label="Discount" inputMode="decimal" placeholder="0" value={d.discount} onChange={(e) => set({ discount: e.target.value })} />
              {can(PERMISSIONS.payment.process) && <Input label="Already paid" inputMode="decimal" placeholder="0" value={d.paid} onChange={(e) => set({ paid: e.target.value })} />}
              {(paisa(d.paid) ?? 0) > 0 && (
                <>
                  <Select label="Paid by" required placeholder="Choose" options={form.payment_methods.map((m) => ({ value: m.id, label: m.name }))} value={d.paidWith} onChange={(e) => set({ paidWith: e.target.value })} />
                  <Input label="Payment number" maxLength={100} value={d.paidReference} onChange={(e) => set({ paidReference: e.target.value })} />
                </>
              )}
            </div>
            <Input label="Note on the order" maxLength={500} value={d.note} onChange={(e) => set({ note: e.target.value })} />
            <dl className="grid grid-cols-[1fr_auto] gap-y-1 border-t border-slate-100 pt-3 text-sm text-slate-700" aria-live="polite">
              <dt>Goods</dt>
              <dd className="text-right">{sums ? formatMoney(rupees(sums.goods)) : "?"}</dd>
              {!d.collects && (
                <>
                  <dt>Delivery</dt>
                  <dd className="text-right">{feeOf(d) ? formatMoney(feeOf(d)) : "?"}</dd>
                </>
              )}
              <dt className="font-semibold text-slate-900">Total</dt>
              <dd className="text-right font-semibold text-slate-900">{sums ? formatMoney(rupees(sums.total)) : "?"}</dd>
              <dt>{d.collects ? "To pay at the shop" : "Cash for the rider"}</dt>
              <dd className="text-right">{sums ? formatMoney(rupees(Math.max(sums.left, 0))) : "?"}</dd>
            </dl>
            <Button type="submit" disabled={Boolean(problem)} loading={create.isPending}>
              Make the order
            </Button>
            {problem && <p className="text-center text-xs text-slate-600">{problem}</p>}
          </CardBody>
        </Card>
      </div>
    </form>
  );
}

function Known({ found, onUse }: { found: PhoneLookup; onUse: () => void }) {
  const { customer, counts, recent, address } = found;
  if (!customer && !recent.length) return <p className="text-sm text-slate-600">A new customer.</p>;
  const came = [`${counts.orders} ${counts.orders === 1 ? "order" : "orders"}`, counts.returned && `${counts.returned} came back`, counts.cancelled && `${counts.cancelled} cancelled`];
  return (
    <div className="flex flex-col gap-3">
      <div className="flex flex-wrap items-center justify-between gap-3 rounded-lg bg-slate-50 px-3 py-2 text-sm text-slate-700">
        <span>
          <strong className="text-slate-900">{customer?.name ?? "Ordered before"}</strong>: {came.filter(Boolean).join(", ")}
          {address && <span className="block text-xs text-slate-600">Last address: {[address.tole, address.area, address.district].filter(Boolean).join(", ")}</span>}
        </span>
        <Button type="button" size="sm" variant="outline" onClick={onUse}>
          Use these details
        </Button>
      </div>
      {customer?.blocked && <Alert variant="danger">This customer is suspended, so no order can be made for them.</Alert>}
      {recent.length > 0 && (
        <Alert variant="warning" title="They already ordered this week">
          <ul>
            {recent.map((o) => (
              <li key={o.id}>
                <Link to={`/app/sales/${o.id}`} target="_blank" className="font-medium underline">
                  {o.number}
                </Link>{" "}
                {formatRelative(o.at)}, {formatMoney(o.total)}, {o.status.toLowerCase()}
                {o.source && `, ${o.source}`}
              </li>
            ))}
          </ul>
        </Alert>
      )}
    </div>
  );
}

function Choices({ label, options, value, onChange }: { label: string; options: { value: string; label: string }[]; value: string; onChange: (value: string) => void }) {
  const name = useId();
  return (
    <fieldset>
      <legend className="mb-1.5 text-sm font-medium text-slate-700">{label}</legend>
      <div className="flex flex-wrap gap-2">
        {options.map((o) => (
          <label
            key={o.value}
            className={cn(
              "cursor-pointer rounded-lg border px-3 py-2 text-sm has-focus-visible:ring-2 has-focus-visible:ring-brand-500",
              value === o.value ? "border-brand-600 bg-brand-50 font-medium text-brand-700" : "border-slate-300 text-slate-700 hover:bg-slate-50",
            )}
          >
            <input type="radio" className="sr-only" name={name} value={o.value} checked={value === o.value} onChange={() => onChange(o.value)} />
            {o.label}
          </label>
        ))}
      </div>
    </fieldset>
  );
}

/** Type a few letters of the area; Enter takes the first. The area decides the branch and the fee. */
function PlaceField({ all, value, onChange }: { all: Place[]; value: Place | null; onChange: (place: Place | null) => void }) {
  const [typed, setTyped] = useState("");
  const found = findPlaces(all, typed);
  if (value) {
    return (
      <div className="flex items-center justify-between gap-3 rounded-lg border border-brand-200 bg-brand-50/40 px-3 py-2 text-sm">
        <span>
          <span className="font-medium text-slate-900">{value.label}</span>
          {value.fee && <span className="text-slate-600"> {formatMoney(value.fee)}</span>}
        </span>
        <button type="button" className="text-xs font-semibold text-brand-700 hover:underline" onClick={() => onChange(null)}>
          Change the area
        </button>
      </div>
    );
  }
  return (
    <div className="flex flex-col gap-2">
      <Input
        label="Area"
        required
        autoComplete="off"
        placeholder="Baluwatar"
        value={typed}
        error={typed.trim().length > 2 && !found.length ? "No courier area is called that. Try the next bigger place." : undefined}
        onChange={(e) => setTyped(e.target.value)}
        onKeyDown={(e) => {
          if (e.key !== "Enter") return;
          e.preventDefault();
          if (found.length) onChange(found[0]);
        }}
      />
      {found.length > 0 && (
        <ul className="flex flex-col divide-y divide-slate-100 rounded-lg border border-slate-200">
          {found.map((p) => (
            <li key={`${p.branch} ${p.area}`}>
              <button type="button" className="flex w-full justify-between gap-3 px-3 py-2 text-left text-sm hover:bg-slate-50" onClick={() => onChange(p)}>
                <span>{p.label}</span>
                {p.fee && <span className="text-slate-600">{formatMoney(p.fee)}</span>}
              </button>
            </li>
          ))}
        </ul>
      )}
    </div>
  );
}
