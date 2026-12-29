import { Minus, Plus, X } from "lucide-react";
import type { ReactNode } from "react";

import { Button } from "@/components/ui/Button";
import { NoneYet } from "@/components/ui/NoneYet";
import { formatMoney } from "@/utils/format";
import { PieceName } from "./PieceName";
import { ProductPicker, type PickedProduct } from "./ProductPicker";

export interface PieceLine {
  key: string;
  product: PickedProduct;
  quantity: string;
  /** What one costs or sells for. Left out where money plays no part. */
  price?: string;
  discount?: string;
}

/** 1250.0000 as somebody would type it: 1250. */
export function plainDecimal(value?: string | null): string {
  if (!value) return "";
  const n = Number(value);
  if (!Number.isFinite(n)) return value;
  return Number.isInteger(n) ? String(n) : n.toFixed(2).replace(/0$/, "");
}

/** The same piece a second time is one more of it, not a second line. */
export function addPiece(lines: PieceLine[], product: PickedProduct, price?: string): PieceLine[] {
  const key = `${product.id}:${product.variant_id ?? "base"}`;
  if (lines.some((l) => l.key === key)) return lines.map((l) => (l.key === key ? { ...l, quantity: String((Number(l.quantity) || 0) + 1) } : l));
  return [...lines, { key, product, quantity: "1", price }];
}

export const lineTotal = (l: PieceLine) => Math.max(0, (Number(l.quantity) || 0) * (Number(l.price) || 0) - (Number(l.discount) || 0));
export const pieceCount = (lines: PieceLine[]) => lines.reduce((sum, l) => sum + (Number(l.quantity) || 0), 0);
export const pieces = (n: number) => `${n} ${n === 1 ? "piece" : "pieces"}`;

export function QuantityStepper({ value, onChange, label, least = 1 }: { value: string; onChange: (value: string) => void; label: string; least?: number }) {
  const step = (by: number) => onChange(String(Math.max(least, (Number(value) || least) + by)));
  const button = "flex h-full w-9 items-center justify-center text-slate-500 hover:text-slate-900";
  return (
    <div className="flex h-10 w-fit items-center rounded-lg border border-slate-300 bg-field">
      <button type="button" aria-label="One less" className={button} onClick={() => step(-1)}>
        <Minus className="h-3.5 w-3.5" />
      </button>
      <input
        type="number"
        min={least}
        step="1"
        aria-label={label}
        value={value}
        onFocus={(e) => e.target.select()}
        onChange={(e) => onChange(e.target.value)}
        className="bare h-full w-12 bg-transparent text-center text-sm font-semibold text-slate-900 outline-none [appearance:textfield] [&::-webkit-inner-spin-button]:appearance-none"
      />
      <button type="button" aria-label="One more" className={button} onClick={() => step(1)}>
        <Plus className="h-3.5 w-3.5" />
      </button>
    </div>
  );
}

interface PieceLinesProps {
  lines: PieceLine[];
  onChange: (lines: PieceLine[]) => void;
  /** "Price" or "Cost of one"; without it no money is shown. */
  priceLabel?: string;
  /** The price a piece starts with. */
  startPrice?: (product: PickedProduct) => string | undefined;
  withDiscount?: boolean;
  currency?: string;
  empty?: ReactNode;
}

/** The pieces of an order, a purchase, a transfer: search, pick the size, and it
 * lands in the list, where how many and for how much are changed in place. */
export function PieceLines({ lines, onChange, priceLabel, startPrice, withDiscount, currency, empty = "Search above and pick a size. It lands here." }: PieceLinesProps) {
  const update = (key: string, part: Partial<PieceLine>) => onChange(lines.map((l) => (l.key === key ? { ...l, ...part } : l)));
  return (
    <div className="flex flex-col gap-4">
      <ProductPicker label="Add a piece" value={null} onChange={(p) => p && onChange(addPiece(lines, p, startPrice?.(p)))} />
      {!lines.length ? (
        <NoneYet>{empty}</NoneYet>
      ) : (
        <ul className="-mx-4 divide-y divide-slate-100 border-t border-slate-100 sm:-mx-5">
          {lines.map((l) => (
            <li key={l.key} className={`grid grid-cols-[1fr_auto] items-center gap-x-4 gap-y-3 px-4 py-4 sm:px-5 ${priceLabel ? "xl:grid-cols-[1fr_auto_auto_auto]" : "sm:grid-cols-[1fr_auto_auto]"}`}>
              <PieceName name={l.product.name} sku={l.product.sku} image={l.product.image_url} />
              <Button type="button" size="sm" variant="ghost" className={priceLabel ? "xl:order-last" : "sm:order-last"} aria-label={`Remove ${l.product.name}`} title="Remove" onClick={() => onChange(lines.filter((x) => x.key !== l.key))}>
                <X className="h-4 w-4" />
              </Button>
              <div className={`col-span-2 flex flex-wrap items-end gap-3 ${priceLabel ? "xl:col-span-1" : "sm:col-span-1"}`}>
                <QuantityStepper value={l.quantity} onChange={(quantity) => update(l.key, { quantity })} label={`How many of ${l.product.name}`} />
                {priceLabel && (
                  <label className="w-28 text-[13px] text-slate-500">
                    {priceLabel}
                    <input type="number" min="0" step="0.01" value={l.price ?? ""} onChange={(e) => update(l.key, { price: e.target.value })} className="mt-1 h-10 w-full px-2.5" />
                  </label>
                )}
                {withDiscount && (
                  <label className="w-24 text-[13px] text-slate-500">
                    Discount
                    <input type="number" min="0" step="0.01" placeholder="0" value={l.discount ?? ""} onChange={(e) => update(l.key, { discount: e.target.value })} className="mt-1 h-10 w-full px-2.5" />
                  </label>
                )}
              </div>
              {priceLabel && <p className="col-span-2 text-right font-semibold whitespace-nowrap text-slate-900 xl:col-span-1 xl:min-w-24">{formatMoney(String(lineTotal(l)), currency)}</p>}
            </li>
          ))}
        </ul>
      )}
    </div>
  );
}
