import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { Check, Minus, Plus, Printer, Receipt, Shirt, X } from "lucide-react";
import { useState } from "react";
import { useNavigate } from "react-router-dom";

import { documentsApi } from "@/api/services/documents";
import { posApi } from "@/api/services/pos";
import { useTenant } from "@/app/providers/TenantProvider";
import { Button } from "@/components/ui/Button";
import { Modal } from "@/components/ui/Modal";
import { useToast } from "@/components/ui/ToastProvider";
import { PERMISSIONS } from "@/constants/permissions";
import { Can } from "@/permissions/Can";
import type { POSCart, POSCartItem, POSProductLookup, POSSession } from "@/types/pos";
import { friendlyErrorMessage } from "@/utils/apiError";
import { formatMoney } from "@/utils/format";
import { CounterPieces } from "./CounterPieces";
import { PayDialog, WAYS_TO_PAY } from "./PayDialog";
import { plainQuantity } from "./styles";

interface FinishedSale {
  orderId: string;
  number: string;
  total: string;
  way: string;
  change: number | null;
  pieces: number;
}

type Paper = "sales_receipt" | "sales_invoice";

const count = (items: POSCartItem[]) => items.reduce((sum, i) => sum + (Number(i.quantity) || 0), 0);
const pieces = (n: number) => `${plainQuantity(n)} ${n === 1 ? "piece" : "pieces"}`;

/** The counter: pieces on the left, this sale on the right. */
export function POSTerminal({ session }: { session: POSSession }) {
  const navigate = useNavigate();
  const { tenant } = useTenant();
  const queryClient = useQueryClient();
  const { push } = useToast();
  const currency = tenant?.currency ?? "NPR";
  const money = (amount: string) => formatMoney(amount, currency);

  const [cart, setCart] = useState<POSCart | null>(null);
  const [paying, setPaying] = useState(false);
  const [finished, setFinished] = useState<FinishedSale | null>(null);
  const [last, setLast] = useState<FinishedSale | null>(null);

  const registers = useQuery({ queryKey: ["pos-registers"], queryFn: posApi.listRegisters });
  const warehouseId = registers.data?.find((r) => r.id === session.register_id)?.warehouse_id;

  const add = useMutation({
    mutationFn: async (piece: POSProductLookup) => {
      const open = cart ?? (await posApi.createCart({ session_id: session.id }));
      const same = open.items?.find((i) => i.product_id === piece.product_id && i.variant_id === piece.variant_id);
      // The same shirt scanned twice is one line of two.
      if (same) await posApi.updateItem(open.id, same.id, { quantity: String(Number(same.quantity) + 1) });
      else await posApi.addItem(open.id, { product_id: piece.product_id, variant_id: piece.variant_id ?? undefined, quantity: "1" });
      return posApi.getCart(open.id);
    },
    onSuccess: setCart,
    onError: (err) => push({ variant: "error", title: "That was not added", description: friendlyErrorMessage(err) }),
  });

  const change = useMutation({
    mutationFn: async ({ item, quantity }: { item: POSCartItem; quantity: number }) => {
      if (quantity <= 0) await posApi.removeItem(cart!.id, item.id);
      else await posApi.updateItem(cart!.id, item.id, { quantity: String(quantity) });
      return posApi.getCart(cart!.id);
    },
    onSuccess: setCart,
    onError: (err) => push({ variant: "error", title: "That was not changed", description: friendlyErrorMessage(err) }),
  });

  const print = useMutation({
    mutationFn: async ({ orderId, paper }: { orderId: string; paper: Paper }) => {
      const doc = await documentsApi.generate(paper, orderId);
      await documentsApi.openDocument(doc.id);
    },
    onError: (err) => push({ variant: "error", title: "The bill was not made", description: friendlyErrorMessage(err) }),
  });
  const printing = (paper: Paper) => print.isPending && print.variables?.paper === paper;

  const checkout = useMutation({
    mutationFn: async ({ way, received }: { way: string; received: number | null }) => ({ paid: await posApi.checkout(cart!.id, way), way, received }),
    onSuccess: ({ paid, way, received }) => {
      const total = paid.totals?.total ?? cart!.totals.total;
      if (paid.sales_order_id) {
        const sale: FinishedSale = {
          orderId: paid.sales_order_id,
          number: paid.order_number ?? "",
          total,
          way: WAYS_TO_PAY.find((w) => w.value === way)?.label ?? way,
          change: received === null ? null : received - Number(total),
          pieces: count(cart!.items),
        };
        setFinished(sale);
        setLast(sale);
      } else push({ variant: "success", title: "Sale finished" });
      setCart(null);
      setPaying(false);
      for (const key of ["dashboard", "sales-orders", "pos-search"]) void queryClient.invalidateQueries({ queryKey: [key] });
    },
  });

  const items = cart?.items ?? [];
  const total = cart?.totals.total ?? "0";
  const busy = add.isPending || change.isPending;
  const pay = () => {
    checkout.reset();
    setPaying(true);
  };

  return (
    <div className="flex h-full flex-col gap-4 pb-20 lg:flex-row lg:gap-5 lg:pb-0">
      <CounterPieces warehouseId={warehouseId} currency={currency} busy={busy} onPick={(piece) => add.mutate(piece)} />

      <section aria-label="This sale" className="flex w-full shrink-0 flex-col rounded-xl border border-slate-200 bg-surface shadow-card lg:w-[23rem] xl:w-[25rem]">
        <header className="flex items-start justify-between gap-3 px-5 pt-4 pb-3">
          <div className="min-w-0">
            <h2 className="wide text-lg leading-tight font-semibold text-slate-900">This sale</h2>
            <p className="mt-0.5 truncate text-[13px] text-slate-500" title={session.cashier_email}>
              {session.register_name}
            </p>
          </div>
          {last && (
            <Can code={PERMISSIONS.document.generate}>
              <Button size="sm" variant="ghost" title={`Print the bill of ${last.number} again`} loading={!finished && printing("sales_receipt")} onClick={() => print.mutate({ orderId: last.orderId, paper: "sales_receipt" })}>
                <Receipt className="h-4 w-4" /> Last bill
              </Button>
            </Can>
          )}
        </header>

        <div className="min-h-0 flex-1 overflow-y-auto border-t border-slate-100">
          {!items.length ? (
            <div className="flex h-full min-h-48 flex-col items-center justify-center gap-3 px-8 py-10 text-center">
              <span aria-hidden className="flex h-14 w-20 items-center justify-center rounded-lg border-2 border-dashed border-slate-300 text-slate-400">
                <Shirt className="h-6 w-6" strokeWidth={1.5} />
              </span>
              <p className="text-sm text-slate-500">Scan a tag or tap a piece to start.</p>
            </div>
          ) : (
            <ul className="divide-y divide-slate-100">
              {items.map((item) => (
                <CartLine key={item.id} item={item} money={money} busy={busy} onChange={(quantity) => change.mutate({ item, quantity })} />
              ))}
            </ul>
          )}
        </div>

        <footer className="border-t border-slate-200 p-5">
          <p className="flex items-baseline justify-between gap-3">
            <span className="text-sm text-slate-500">{items.length ? pieces(count(items)) : "Total"}</span>
            <span className="wide text-3xl leading-none font-semibold text-slate-900">{money(total)}</span>
          </p>
          <Button className="mt-4 hidden w-full lg:inline-flex" size="lg" disabled={!items.length || busy} onClick={pay}>
            Take payment
          </Button>
        </footer>
      </section>

      {/* On a phone the sale is below the pieces: the total and the button stay in reach. */}
      {items.length > 0 && (
        <div className="fixed inset-x-0 bottom-0 z-20 flex items-center justify-between gap-3 border-t border-slate-200 bg-raised px-4 py-3 shadow-pop lg:hidden">
          <p className="leading-tight">
            <span className="block text-[13px] text-slate-500">{pieces(count(items))}</span>
            <span className="text-lg font-semibold text-slate-900">{money(total)}</span>
          </p>
          <Button size="lg" disabled={busy} onClick={pay}>
            Take payment
          </Button>
        </div>
      )}

      {paying && cart && (
        <PayDialog total={total} currency={currency} error={checkout.error} loading={checkout.isPending} onClose={() => setPaying(false)} onPay={(way, received) => checkout.mutate({ way, received })} />
      )}

      <Modal
        open={!!finished}
        onClose={() => setFinished(null)}
        title="Sale finished"
        size="md"
        footer={
          <div className="flex w-full items-center justify-between gap-2">
            <Button variant="ghost" onClick={() => navigate(`/app/sales/${finished!.orderId}`)}>
              Open the order
            </Button>
            <Button onClick={() => setFinished(null)}>Next sale</Button>
          </div>
        }
      >
        {finished && (
          <div className="flex flex-col gap-5">
            <div>
              <p className="flex items-center gap-1.5 text-sm font-medium text-success-600">
                <Check aria-hidden className="h-4 w-4" /> Paid, {finished.way.toLowerCase()}
              </p>
              <p className="wide mt-1 text-4xl leading-tight font-semibold text-slate-900">{money(finished.total)}</p>
              <p className="mt-1 text-sm text-slate-500">
                {finished.number} · {pieces(finished.pieces)}
              </p>
            </div>
            {finished.change !== null && finished.change > 0 && (
              <p className="flex items-baseline justify-between rounded-lg bg-success-50 px-4 py-3">
                <span className="text-sm text-slate-700">Give back</span>
                <span className="wide text-2xl font-semibold text-success-700">{money(String(finished.change))}</span>
              </p>
            )}
            <Can code={PERMISSIONS.document.generate}>
              <div className="grid grid-cols-1 gap-2 sm:grid-cols-2">
                <Button size="lg" variant="outline" loading={printing("sales_receipt")} onClick={() => print.mutate({ orderId: finished.orderId, paper: "sales_receipt" })}>
                  <Receipt className="h-4 w-4" /> Small bill (80 mm)
                </Button>
                <Button size="lg" variant="outline" loading={printing("sales_invoice")} onClick={() => print.mutate({ orderId: finished.orderId, paper: "sales_invoice" })}>
                  <Printer className="h-4 w-4" /> Full page (A4)
                </Button>
              </div>
            </Can>
          </div>
        )}
      </Modal>
    </div>
  );
}

function CartLine({ item, money, busy, onChange }: { item: POSCartItem; money: (amount: string) => string; busy: boolean; onChange: (quantity: number) => void }) {
  const quantity = Number(item.quantity);
  const options = item.display_name.startsWith(`${item.product_name} - `) ? item.display_name.slice(item.product_name.length + 3) : "";
  return (
    <li className="px-5 py-3.5">
      <div className="flex items-start justify-between gap-3">
        <div className="min-w-0">
          <p className="text-sm leading-snug font-medium text-slate-900">{item.product_name}</p>
          <p className="mt-0.5 text-[13px] text-slate-500">
            {options && <>{options} · </>}
            {money(item.effective_unit_price)}
          </p>
        </div>
        <p className="shrink-0 text-sm font-semibold text-slate-900">{money(String(Number(item.effective_unit_price) * quantity))}</p>
      </div>
      <div className="mt-2.5 flex items-center justify-between">
        <div className="flex items-center rounded-lg border border-slate-300">
          <Step label={`One less ${item.display_name}`} disabled={busy} onClick={() => onChange(quantity - 1)}>
            <Minus className="h-4 w-4" />
          </Step>
          <span className="min-w-8 text-center text-sm font-semibold text-slate-900">{plainQuantity(item.quantity)}</span>
          <Step label={`One more ${item.display_name}`} disabled={busy} onClick={() => onChange(quantity + 1)}>
            <Plus className="h-4 w-4" />
          </Step>
        </div>
        <Step label={`Remove ${item.display_name}`} disabled={busy} onClick={() => onChange(0)}>
          <X className="h-4 w-4" />
        </Step>
      </div>
    </li>
  );
}

function Step({ label, disabled, onClick, children }: { label: string; disabled: boolean; onClick: () => void; children: React.ReactNode }) {
  return (
    <button type="button" aria-label={label} title={label} disabled={disabled} onClick={onClick} className="flex h-10 w-10 items-center justify-center rounded-lg text-slate-500 hover:bg-slate-100 hover:text-slate-900 disabled:opacity-50">
      {children}
    </button>
  );
}
