import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import {
  Banknote,
  Barcode,
  CheckCircle2,
  CreditCard,
  ExternalLink,
  Minus,
  Package,
  Plus,
  Printer,
  Receipt,
  Search,
  ShoppingCart,
  Smartphone,
  Trash2,
} from "lucide-react";
import { useState } from "react";
import { useNavigate } from "react-router-dom";

import { documentsApi } from "@/api/services/documents";
import { posApi } from "@/api/services/pos";
import { useTenant } from "@/app/providers/TenantProvider";
import { Alert } from "@/components/ui/Alert";
import { Badge } from "@/components/ui/Badge";
import { Button } from "@/components/ui/Button";
import { EmptyState } from "@/components/ui/EmptyState";
import { Input } from "@/components/ui/Field";
import { Modal } from "@/components/ui/Modal";
import { useToast } from "@/components/ui/ToastProvider";
import { PERMISSIONS } from "@/constants/permissions";
import { useDebouncedValue } from "@/hooks/useDebouncedValue";
import { Can } from "@/permissions/Can";
import type { POSCart, POSSession } from "@/types/pos";
import { friendlyErrorMessage } from "@/utils/apiError";
import { formatMoney, resolveMediaUrl } from "@/utils/format";

interface CompletedSale {
  salesOrderId: string;
  orderNumber: string;
  total: string;
  tenderType: string;
  cashReceived: number | null;
  changeDue: number | null;
  itemCount: number;
}

const TENDER_OPTIONS = [
  { value: "cash", label: "Cash", hint: "Notes & change", icon: Banknote },
  { value: "card", label: "Card", hint: "Debit / Credit", icon: CreditCard },
  { value: "mobile_wallet", label: "QR / Wallet", hint: "eSewa, Khalti, Fonepay", icon: Smartphone },
] as const;

function cleanQty(qty: string | number): string {
  const n = Number(qty);
  if (!Number.isFinite(n)) return String(qty);
  return Number.isInteger(n) ? String(n) : n.toFixed(2).replace(/0$/, "");
}

export function POSTerminal({ session }: { session: POSSession }) {
  const navigate = useNavigate();
  const { tenant } = useTenant();
  const queryClient = useQueryClient();
  const { push } = useToast();
  const currency = tenant?.currency ?? "NPR";

  const [query, setQuery] = useState("");
  const debounced = useDebouncedValue(query, 200);
  const [cart, setCart] = useState<POSCart | null>(null);
  const [payOpen, setPayOpen] = useState(false);
  const [tenderType, setTenderType] = useState<string>("cash");
  const [cashReceived, setCashReceived] = useState("");
  const [completedSale, setCompletedSale] = useState<CompletedSale | null>(null);
  const [lastSale, setLastSale] = useState<CompletedSale | null>(null);

  const { data: results, isFetching } = useQuery({
    queryKey: ["pos-search", debounced],
    queryFn: () => posApi.searchProducts(debounced),
    enabled: debounced.length >= 1,
  });

  const ensureCartId = async (): Promise<string> => {
    if (cart) return cart.id;
    const created = await posApi.createCart({ session_id: session.id });
    setCart(created);
    return created.id;
  };

  const addProduct = useMutation({
    mutationFn: async ({ productId, variantId }: { productId: string; variantId?: string | null }) => {
      const cartId = await ensureCartId();
      await posApi.addItem(cartId, {
        product_id: productId,
        variant_id: variantId ?? undefined,
        quantity: "1",
      });
      return posApi.getCart(cartId);
    },
    onSuccess: (fresh) => {
      setCart(fresh);
      setQuery("");
    },
    onError: (err) => push({ variant: "error", title: "Couldn't add item", description: friendlyErrorMessage(err) }),
  });

  const changeQty = useMutation({
    mutationFn: async ({ itemId, quantity }: { itemId: number; quantity: number }) => {
      if (!cart) throw new Error("No active cart");
      if (quantity <= 0) {
        await posApi.removeItem(cart.id, itemId);
      } else {
        await posApi.updateItem(cart.id, itemId, { quantity: String(quantity) });
      }
      return posApi.getCart(cart.id);
    },
    onSuccess: (fresh) => setCart(fresh),
    onError: (err) => push({ variant: "error", title: "Couldn't update cart", description: friendlyErrorMessage(err) }),
  });

  const printDocMutation = useMutation({
    mutationFn: async ({ orderId, docType }: { orderId: string; docType: "sales_receipt" | "sales_invoice" }) => {
      const doc = await documentsApi.generate(docType, orderId);
      await documentsApi.openDocument(doc.id);
      return docType;
    },
    onSuccess: (docType) => {
      push({
        variant: "success",
        title: docType === "sales_receipt" ? "Receipt opened for printing" : "A4 Invoice / Bill opened",
      });
    },
    onError: (err) =>
      push({ variant: "error", title: "Couldn't generate bill", description: friendlyErrorMessage(err) }),
  });

  const checkout = useMutation({
    mutationFn: () => posApi.checkout(cart!.id, tenderType),
    onSuccess: (checkedOutCart) => {
      const totalNum = Number(checkedOutCart.totals?.total ?? cart?.totals.total ?? 0);
      const receivedNum = tenderType === "cash" && cashReceived ? Number(cashReceived) : null;
      const changeNum = receivedNum !== null && receivedNum >= totalNum ? receivedNum - totalNum : null;
      const pieces = (cart?.items ?? []).reduce((sum, i) => sum + (Number(i.quantity) || 0), 0);

      if (checkedOutCart.sales_order_id) {
        const saleInfo: CompletedSale = {
          salesOrderId: checkedOutCart.sales_order_id,
          orderNumber: checkedOutCart.order_number ?? "Sale",
          total: checkedOutCart.totals?.total ?? cart?.totals.total ?? "0",
          tenderType,
          cashReceived: receivedNum,
          changeDue: changeNum,
          itemCount: pieces,
        };
        setCompletedSale(saleInfo);
        setLastSale(saleInfo);
      } else {
        push({ variant: "success", title: "Sale completed" });
      }

      setCart(null);
      setPayOpen(false);
      setCashReceived("");
      void queryClient.invalidateQueries({ queryKey: ["dashboard"] });
      void queryClient.invalidateQueries({ queryKey: ["sales-orders"] });
    },
    onError: (err) => push({ variant: "error", title: "Payment failed", description: friendlyErrorMessage(err) }),
  });

  const items = cart?.items ?? [];
  const totalPieces = items.reduce((sum, i) => sum + (Number(i.quantity) || 0), 0);
  const cartTotalNum = Number(cart?.totals.total ?? 0);
  const cashReceivedNum = Number(cashReceived);
  const liveChange =
    tenderType === "cash" && cashReceived !== "" && Number.isFinite(cashReceivedNum)
      ? cashReceivedNum - cartTotalNum
      : null;

  const openPayModal = () => {
    setTenderType("cash");
    setCashReceived("");
    setPayOpen(true);
  };

  return (
    <div className="flex h-full flex-col gap-4">
      {/* Top Counter Strip */}
      <div className="flex flex-wrap items-center justify-between gap-3 rounded-xl border border-slate-200 bg-surface px-4 py-2.5 ">
        <div className="flex flex-wrap items-center gap-2.5 text-xs">
          <span className="inline-flex items-center gap-1.5 font-semibold text-slate-900">
            <span className="h-2 w-2 rounded-full bg-success-500" />
            {session.register_name}
          </span>
          <span className="text-slate-300">•</span>
          <span className="text-slate-500">Cashier: {session.cashier_email}</span>
        </div>

        <div className="flex items-center gap-2">
          {lastSale && (
            <Can code={PERMISSIONS.document.generate}>
              <Button
                size="sm"
                variant="outline"
                loading={
                  printDocMutation.isPending &&
                  printDocMutation.variables?.orderId === lastSale.salesOrderId &&
                  printDocMutation.variables?.docType === "sales_receipt"
                }
                onClick={() =>
                  printDocMutation.mutate({ orderId: lastSale.salesOrderId, docType: "sales_receipt" })
                }
              >
                <Receipt className="h-3.5 w-3.5 text-brand-600" /> Reprint Last ({lastSale.orderNumber})
              </Button>
            </Can>
          )}
        </div>
      </div>

      {/* Main Split Workspace */}
      <div className="flex min-h-0 flex-1 flex-col gap-4 lg:flex-row">
        {/* LEFT: Product Search & Grid */}
        <div className="flex flex-1 flex-col gap-3">
          <div className="relative">
            <Search className="pointer-events-none absolute left-3.5 top-1/2 h-4 w-4 -translate-y-1/2 text-slate-400" />
            <input
              autoFocus
              value={query}
              onChange={(e) => setQuery(e.target.value)}
              onKeyDown={(e) => {
                if (e.key === "Enter" && results && results[0]) {
                  addProduct.mutate({
                    productId: results[0].product_id,
                    variantId: results[0].variant_id,
                  });
                }
              }}
              placeholder="Scan hangtag barcode or search style name, size, color, SKU..."
              className="h-12 w-full rounded-xl border border-slate-200 bg-surface pl-10 pr-24 text-sm  focus:border-brand-500 focus:outline-none focus:ring-2 focus:ring-brand-500/20"
            />
            <span className="pointer-events-none absolute right-3 top-1/2 inline-flex -translate-y-1/2 items-center gap-1 rounded-md bg-slate-100 px-2 py-1 text-[11px] font-medium text-slate-500">
              <Barcode className="h-3.5 w-3.5" /> Scan Ready
            </span>
          </div>

          <div className="grid flex-1 auto-rows-min grid-cols-2 gap-3 overflow-y-auto sm:grid-cols-3 xl:grid-cols-4">
            {(results ?? []).map((p) => {
              const stock = Number(p.available_quantity);
              const isOut = !p.is_active || stock <= 0;
              return (
                <button
                  key={p.variant_id ?? p.product_id}
                  type="button"
                  onClick={() => addProduct.mutate({ productId: p.product_id, variantId: p.variant_id })}
                  disabled={isOut || addProduct.isPending}
                  className="group flex flex-col items-start gap-1 rounded-xl border border-slate-200 bg-surface p-3 text-left  transition-all hover:border-brand-400 hover: disabled:cursor-not-allowed disabled:opacity-50"
                >
                  {p.image_url ? (
                    <img
                      src={resolveMediaUrl(p.image_url)}
                      alt={p.display_name}
                      className="mb-1.5 aspect-square w-full rounded-lg bg-slate-100 object-cover transition-transform group-hover:scale-[1.02]"
                    />
                  ) : (
                    <div className="mb-1.5 flex aspect-square w-full items-center justify-center rounded-lg bg-slate-50">
                      <Package className="h-7 w-7 text-slate-300" />
                    </div>
                  )}
                  <span className="line-clamp-2 text-sm font-semibold text-slate-900">{p.display_name}</span>
                  <span className="font-mono text-[11px] text-slate-400">{p.sku}</span>
                  <div className="mt-auto flex w-full items-center justify-between pt-1.5">
                    <span className="text-sm font-bold text-brand-600">{formatMoney(p.unit_price, currency)}</span>
                    <span
                      className={`rounded-full px-2 py-0.5 text-[10px] font-semibold ${
                        stock <= 0
                          ? "bg-danger-50 text-danger-700"
                          : stock <= 3
                            ? "bg-warning-50 text-warning-700"
                            : "bg-success-50 text-success-700"
                      }`}
                    >
                      {stock <= 0 ? "Out" : `${cleanQty(stock)} left`}
                    </span>
                  </div>
                </button>
              );
            })}

            {debounced.length === 0 && (
              <div className="col-span-full flex flex-col items-center justify-center rounded-xl border border-dashed border-slate-200 bg-slate-50/60 py-16 text-center">
                <Barcode className="h-9 w-9 text-slate-300" />
                <p className="mt-2.5 text-sm font-semibold text-slate-700">Ready to ring up a sale</p>
                <p className="mt-1 max-w-xs text-xs text-slate-400">
                  Scan a clothing barcode hangtag or type any style name / SKU above to add items to the counter cart.
                </p>
              </div>
            )}

            {debounced.length >= 1 && !isFetching && (results ?? []).length === 0 && (
              <div className="col-span-full">
                <EmptyState title="No matching styles found" description="Try a different name, SKU, or barcode." />
              </div>
            )}
          </div>
        </div>

        {/* RIGHT: Counter Cart */}
        <div className="flex w-full flex-col rounded-xl border border-slate-200 bg-surface  lg:w-96">
          <div className="flex items-center justify-between border-b border-slate-100 px-4 py-3">
            <div className="flex items-center gap-2">
              <ShoppingCart className="h-4 w-4 text-brand-600" />
              <h2 className="text-sm font-semibold text-slate-900">Counter Cart</h2>
            </div>
            {items.length > 0 && (
              <Badge status="info">
                {totalPieces} pc{totalPieces === 1 ? "" : "s"}
              </Badge>
            )}
          </div>

          <div className="flex-1 overflow-y-auto p-3">
            {items.length === 0 ? (
              <EmptyState title="Cart is empty" description="Scan a hangtag or click a style to add it." />
            ) : (
              <ul className="flex flex-col gap-2">
                {items.map((item) => {
                  const lineAmount = Number(item.effective_unit_price) * Number(item.quantity);
                  return (
                    <li
                      key={item.id}
                      className="flex flex-col gap-2 rounded-xl border border-slate-100 bg-slate-50/50 p-2.5"
                    >
                      <div className="flex items-start justify-between gap-2">
                        <div className="min-w-0 flex-1">
                          <p className="truncate text-sm font-semibold text-slate-900">{item.product_name}</p>
                          <p className="text-xs text-slate-400">
                            {formatMoney(item.effective_unit_price, currency)} each
                          </p>
                        </div>
                        <span className="shrink-0 text-sm font-semibold text-slate-900">
                          {formatMoney(String(lineAmount), currency)}
                        </span>
                      </div>
                      <div className="flex items-center justify-between">
                        <div className="flex items-center rounded-lg border border-slate-200 bg-surface">
                          <button aria-label="One less" title="One less"
                            type="button"
                            onClick={() => changeQty.mutate({ itemId: item.id, quantity: Number(item.quantity) - 1 })}
                            className="flex h-7 w-7 items-center justify-center text-slate-500 hover:bg-slate-50 hover:text-slate-900"
                          >
                            <Minus className="h-3.5 w-3.5" />
                          </button>
                          <span className="w-8 text-center text-xs font-semibold text-slate-900">
                            {cleanQty(item.quantity)}
                          </span>
                          <button aria-label="One more" title="One more"
                            type="button"
                            onClick={() => changeQty.mutate({ itemId: item.id, quantity: Number(item.quantity) + 1 })}
                            className="flex h-7 w-7 items-center justify-center text-slate-500 hover:bg-slate-50 hover:text-slate-900"
                          >
                            <Plus className="h-3.5 w-3.5" />
                          </button>
                        </div>
                        <button
                          type="button"
                          title="Remove item"
                          onClick={() => changeQty.mutate({ itemId: item.id, quantity: 0 })}
                          className="rounded p-1 text-slate-400 hover:bg-danger-50 hover:text-danger-600"
                        >
                          <Trash2 className="h-3.5 w-3.5" />
                        </button>
                      </div>
                    </li>
                  );
                })}
              </ul>
            )}
          </div>

          <div className="border-t border-slate-100 bg-slate-50/50 p-4">
            <div className="flex items-center justify-between text-xs text-slate-500">
              <span>Subtotal ({totalPieces} pcs)</span>
              <span className="font-medium text-slate-700">{formatMoney(cart?.totals.subtotal ?? "0", currency)}</span>
            </div>
            <div className="mt-1.5 flex items-baseline justify-between text-slate-900">
              <span className="text-sm font-semibold">Total Payable</span>
              <span className="text-xl font-bold">{formatMoney(cart?.totals.total ?? "0", currency)}</span>
            </div>
            <Button className="mt-3 w-full justify-center" size="lg" disabled={items.length === 0} onClick={openPayModal}>
              Charge {items.length > 0 ? formatMoney(cart?.totals.total ?? "0", currency) : ""}
            </Button>
          </div>
        </div>
      </div>

      {/* Payment Modal with Visual Tender Tiles & Cash Change Calculator */}
      <Modal
        open={payOpen}
        onClose={() => setPayOpen(false)}
        title="Complete Payment"
        description="Choose payment method and confirm to complete the sale and print the bill."
        size="md"
        footer={
          <>
            <Button variant="outline" onClick={() => setPayOpen(false)} disabled={checkout.isPending}>
              Cancel
            </Button>
            <Button loading={checkout.isPending} onClick={() => checkout.mutate()}>
              <CheckCircle2 className="h-4 w-4" /> Complete Sale &amp; Bill
            </Button>
          </>
        }
      >
        <div className="flex flex-col gap-4">
          {checkout.isError && <Alert variant="danger">{friendlyErrorMessage(checkout.error)}</Alert>}

          <div className="flex items-center justify-between rounded-xl bg-slate-900 px-4 py-3.5 text-on-fill">
            <div>
              <p className="text-xs text-slate-400">Amount Due ({totalPieces} pcs)</p>
              <p className="text-2xl font-bold">{formatMoney(cart?.totals.total ?? "0", currency)}</p>
            </div>
            <Badge status="info">{session.register_name}</Badge>
          </div>

          <div>
            <p className="mb-2 text-xs font-semibold text-slate-500">Payment Method</p>
            <div className="grid grid-cols-3 gap-2">
              {TENDER_OPTIONS.map((opt) => {
                const Icon = opt.icon;
                const active = tenderType === opt.value;
                return (
                  <button
                    key={opt.value}
                    type="button"
                    onClick={() => setTenderType(opt.value)}
                    className={`flex flex-col items-center gap-1 rounded-xl border p-3 text-center transition-all ${
                      active
                        ? "border-brand-600 bg-brand-50 text-brand-700 ring-2 ring-brand-600/20"
                        : "border-slate-200 bg-surface text-slate-700 hover:border-slate-300 hover:bg-slate-50"
                    }`}
                  >
                    <Icon className="h-5 w-5" />
                    <span className="text-xs font-semibold">{opt.label}</span>
                    <span className="text-[10px] text-slate-400">{opt.hint}</span>
                  </button>
                );
              })}
            </div>
          </div>

          {tenderType === "cash" && (
            <div className="flex flex-col gap-2.5 rounded-xl border border-slate-200 bg-slate-50/70 p-3.5">
              <Input
                label={`Cash Received (${currency}) — Optional`}
                type="number"
                min="0"
                step="1"
                placeholder={String(Math.ceil(cartTotalNum))}
                value={cashReceived}
                onChange={(e) => setCashReceived(e.target.value)}
              />
              <div className="flex flex-wrap gap-1.5">
                {[cartTotalNum, 500, 1000, 2000, 5000]
                  .filter((v, i, arr) => v >= cartTotalNum && arr.indexOf(v) === i)
                  .slice(0, 4)
                  .map((amt) => (
                    <button
                      key={amt}
                      type="button"
                      onClick={() => setCashReceived(String(amt))}
                      className="rounded-md border border-slate-200 bg-surface px-2.5 py-1 text-xs font-medium text-slate-700 hover:border-brand-400 hover:text-brand-700"
                    >
                      {amt === cartTotalNum ? "Exact" : formatMoney(String(amt), currency)}
                    </button>
                  ))}
              </div>
              {liveChange !== null && (
                <div
                  className={`flex items-center justify-between rounded-lg px-3 py-2 text-xs font-semibold ${
                    liveChange >= 0 ? "bg-success-50 text-success-800" : "bg-warning-50 text-warning-800"
                  }`}
                >
                  <span>{liveChange >= 0 ? "Change to Return" : "Short By"}</span>
                  <span className="text-sm">{formatMoney(String(Math.abs(liveChange)), currency)}</span>
                </div>
              )}
            </div>
          )}
        </div>
      </Modal>

      {/* Sale Complete + 1-Click Bill / Receipt Printing Modal */}
      <Modal
        open={Boolean(completedSale)}
        onClose={() => setCompletedSale(null)}
        title="Sale Completed"
        size="md"
        footer={
          <div className="flex w-full items-center justify-between">
            {completedSale && (
              <Button
                variant="ghost"
                size="sm"
                onClick={() => {
                  const orderId = completedSale.salesOrderId;
                  setCompletedSale(null);
                  navigate(`/app/sales/${orderId}`);
                }}
              >
                <ExternalLink className="h-3.5 w-3.5" /> View Order
              </Button>
            )}
            <Button onClick={() => setCompletedSale(null)}>Start Next Sale</Button>
          </div>
        }
      >
        {completedSale && (
          <div className="flex flex-col items-center gap-4 py-2 text-center">
            <div className="flex h-14 w-14 items-center justify-center rounded-full bg-success-100 text-success-600">
              <CheckCircle2 className="h-8 w-8" />
            </div>

            <div>
              <p className="text-xs font-semibold text-slate-400">
                Bill #{completedSale.orderNumber}
              </p>
              <p className="mt-1 text-3xl font-bold text-slate-900">
                {formatMoney(completedSale.total, currency)}
              </p>
              <p className="mt-1 text-xs text-slate-500">
                {completedSale.itemCount} pc{completedSale.itemCount === 1 ? "" : "s"} • Paid via{" "}
                <span className="font-medium capitalize text-slate-700">
                  {completedSale.tenderType.replace(/_/g, " ")}
                </span>
              </p>
              {completedSale.changeDue !== null && completedSale.changeDue > 0 && (
                <div className="mt-2 inline-flex items-center gap-1.5 rounded-full bg-success-50 px-3 py-1 text-xs font-semibold text-success-700">
                  Change Returned: {formatMoney(String(completedSale.changeDue), currency)}
                </div>
              )}
            </div>

            <Can code={PERMISSIONS.document.generate}>
              <div className="mt-2 grid w-full grid-cols-1 gap-2.5 sm:grid-cols-2">
                <Button
                  size="lg"
                  className="w-full justify-center"
                  loading={
                    printDocMutation.isPending &&
                    printDocMutation.variables?.orderId === completedSale.salesOrderId &&
                    printDocMutation.variables?.docType === "sales_receipt"
                  }
                  onClick={() =>
                    printDocMutation.mutate({ orderId: completedSale.salesOrderId, docType: "sales_receipt" })
                  }
                >
                  <Receipt className="h-4 w-4" /> Print Receipt (80mm)
                </Button>
                <Button
                  size="lg"
                  variant="outline"
                  className="w-full justify-center"
                  loading={
                    printDocMutation.isPending &&
                    printDocMutation.variables?.orderId === completedSale.salesOrderId &&
                    printDocMutation.variables?.docType === "sales_invoice"
                  }
                  onClick={() =>
                    printDocMutation.mutate({ orderId: completedSale.salesOrderId, docType: "sales_invoice" })
                  }
                >
                  <Printer className="h-4 w-4" /> Print A4 Bill
                </Button>
              </div>
            </Can>
          </div>
        )}
      </Modal>
    </div>
  );
}
