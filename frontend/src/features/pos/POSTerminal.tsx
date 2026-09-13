import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { Minus, Plus, Search, ShoppingCart, Trash2 } from "lucide-react";
import { useState } from "react";

import { posApi } from "@/api/services/pos";
import { Alert } from "@/components/ui/Alert";
import { Button } from "@/components/ui/Button";
import { EmptyState } from "@/components/ui/EmptyState";
import { Modal } from "@/components/ui/Modal";
import { Select } from "@/components/ui/Field";
import { useToast } from "@/components/ui/ToastProvider";
import { useDebouncedValue } from "@/hooks/useDebouncedValue";
import { useTenant } from "@/app/providers/TenantProvider";
import { friendlyErrorMessage } from "@/utils/apiError";
import { formatMoney } from "@/utils/format";
import type { POSCart, POSSession } from "@/types/pos";

/**
 * POS terminal (spec sections 23-25). Optimized for speed: a search box
 * that also accepts a scanned barcode (Enter adds the top match), a live
 * cart panel, and a payment modal. Every item mutation re-fetches the
 * cart's own GET afterward (`posApi.getCart`) rather than trusting the
 * item-only response the add/update/remove endpoints actually return
 * (apps.pos.views.cart.POSCartViewSet.items/item_detail) -- that's the
 * one place totals are computed, never re-derived here (spec section 72).
 */
export function POSTerminal({ session }: { session: POSSession }) {
  const { tenant } = useTenant();
  const queryClient = useQueryClient();
  const { push } = useToast();
  const currency = tenant?.currency ?? "NPR";

  const [query, setQuery] = useState("");
  const debounced = useDebouncedValue(query, 250);
  const [cart, setCart] = useState<POSCart | null>(null);
  const [payOpen, setPayOpen] = useState(false);
  const [tenderType, setTenderType] = useState("cash");

  const { data: results } = useQuery({
    queryKey: ["pos-search", debounced],
    queryFn: () => posApi.searchProducts(debounced),
    enabled: debounced.length >= 2,
  });

  const ensureCartId = async (): Promise<string> => {
    if (cart) return cart.id;
    const created = await posApi.createCart({ session_id: session.id });
    setCart(created);
    return created.id;
  };

  const addProduct = useMutation({
    mutationFn: async (productId: string) => {
      const cartId = await ensureCartId();
      await posApi.addItem(cartId, { product_id: productId, quantity: "1" });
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

  const checkout = useMutation({
    mutationFn: () => posApi.checkout(cart!.id, tenderType),
    onSuccess: () => {
      push({ variant: "success", title: "Sale completed" });
      setCart(null);
      setPayOpen(false);
      void queryClient.invalidateQueries({ queryKey: ["dashboard"] });
    },
    onError: (err) => push({ variant: "error", title: "Payment failed", description: friendlyErrorMessage(err) }),
  });

  const items = cart?.items ?? [];

  return (
    <div className="flex h-full flex-col gap-4 lg:flex-row">
      {/* Product search / catalog */}
      <div className="flex flex-1 flex-col gap-3">
        <div className="relative">
          <Search className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-slate-400" />
          <input
            autoFocus
            value={query}
            onChange={(e) => setQuery(e.target.value)}
            onKeyDown={(e) => {
              if (e.key === "Enter" && results && results[0]) addProduct.mutate(results[0].product_id);
            }}
            placeholder="Search product or scan barcode..."
            className="h-12 w-full rounded-xl border border-slate-200 bg-white pl-10 pr-4 text-base shadow-sm focus-visible:border-brand-500"
          />
        </div>

        <div className="grid flex-1 auto-rows-min grid-cols-2 gap-3 overflow-y-auto sm:grid-cols-3 xl:grid-cols-4">
          {(results ?? []).map((p) => (
            <button
              key={p.variant_id ?? p.product_id}
              type="button"
              onClick={() => addProduct.mutate(p.product_id)}
              disabled={!p.is_active || Number(p.available_quantity) <= 0}
              className="flex flex-col items-start gap-1 rounded-xl border border-slate-200 bg-white p-3 text-left shadow-sm hover:border-brand-400 disabled:cursor-not-allowed disabled:opacity-50"
            >
              <span className="line-clamp-2 text-sm font-medium text-slate-900">{p.display_name}</span>
              <span className="text-xs text-slate-400">{p.sku}</span>
              <span className="mt-auto text-sm font-semibold text-brand-600">{formatMoney(p.unit_price, currency)}</span>
              <span className="text-xs text-slate-400">{p.available_quantity} in stock</span>
            </button>
          ))}
          {debounced.length >= 2 && (results ?? []).length === 0 && (
            <div className="col-span-full">
              <EmptyState title="No matching products" description="Try a different name, SKU, or barcode." />
            </div>
          )}
        </div>
      </div>

      {/* Cart */}
      <div className="flex w-full flex-col rounded-xl border border-slate-200 bg-white shadow-sm lg:w-96">
        <div className="flex items-center gap-2 border-b border-slate-100 px-4 py-3">
          <ShoppingCart className="h-4 w-4 text-slate-400" />
          <h2 className="text-sm font-semibold text-slate-900">Cart</h2>
        </div>

        <div className="flex-1 overflow-y-auto p-3">
          {items.length === 0 ? (
            <EmptyState title="Cart is empty" description="Search or scan a product to add it." />
          ) : (
            <ul className="flex flex-col gap-2">
              {items.map((item) => (
                <li key={item.id} className="flex items-center justify-between gap-2 rounded-lg border border-slate-100 p-2">
                  <div className="min-w-0 flex-1">
                    <p className="truncate text-sm font-medium text-slate-800">{item.product_name}</p>
                    <p className="text-xs text-slate-400">{formatMoney(item.effective_unit_price, currency)} each</p>
                  </div>
                  <div className="flex items-center gap-1.5">
                    <button
                      type="button"
                      onClick={() => changeQty.mutate({ itemId: item.id, quantity: Number(item.quantity) - 1 })}
                      className="rounded p-1 text-slate-400 hover:bg-slate-100"
                    >
                      <Minus className="h-3.5 w-3.5" />
                    </button>
                    <span className="w-6 text-center text-sm">{item.quantity}</span>
                    <button
                      type="button"
                      onClick={() => changeQty.mutate({ itemId: item.id, quantity: Number(item.quantity) + 1 })}
                      className="rounded p-1 text-slate-400 hover:bg-slate-100"
                    >
                      <Plus className="h-3.5 w-3.5" />
                    </button>
                    <button
                      type="button"
                      onClick={() => changeQty.mutate({ itemId: item.id, quantity: 0 })}
                      className="ml-1 rounded p-1 text-slate-400 hover:bg-danger-50 hover:text-danger-600"
                    >
                      <Trash2 className="h-3.5 w-3.5" />
                    </button>
                  </div>
                </li>
              ))}
            </ul>
          )}
        </div>

        <div className="border-t border-slate-100 p-4">
          <div className="flex items-center justify-between text-sm text-slate-500">
            <span>Subtotal</span>
            <span>{formatMoney(cart?.totals.subtotal ?? "0", currency)}</span>
          </div>
          <div className="mt-1 flex items-center justify-between text-base font-semibold text-slate-900">
            <span>Total</span>
            <span>{formatMoney(cart?.totals.total ?? "0", currency)}</span>
          </div>
          <Button className="mt-3 w-full" size="lg" disabled={items.length === 0} onClick={() => setPayOpen(true)}>
            Pay
          </Button>
        </div>
      </div>

      <Modal
        open={payOpen}
        onClose={() => setPayOpen(false)}
        title="Complete Payment"
        footer={
          <>
            <Button variant="outline" onClick={() => setPayOpen(false)}>
              Cancel
            </Button>
            <Button loading={checkout.isPending} onClick={() => checkout.mutate()}>
              Confirm Payment
            </Button>
          </>
        }
      >
        <div className="flex flex-col gap-4">
          {checkout.isError && <Alert variant="danger">{friendlyErrorMessage(checkout.error)}</Alert>}
          <div className="flex items-center justify-between rounded-lg bg-slate-50 p-4">
            <span className="text-sm text-slate-500">Total</span>
            <span className="text-2xl font-semibold text-slate-900">{formatMoney(cart?.totals.total ?? "0", currency)}</span>
          </div>
          <Select
            label="Payment Method"
            value={tenderType}
            onChange={(e) => setTenderType(e.target.value)}
            options={[
              { value: "cash", label: "Cash" },
              { value: "card", label: "Card" },
              { value: "mobile_wallet", label: "Mobile Wallet" },
            ]}
          />
        </div>
      </Modal>
    </div>
  );
}
