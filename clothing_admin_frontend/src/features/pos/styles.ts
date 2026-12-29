import type { POSProductLookup } from "@/types/pos";

/** One tile at the counter: a style, and the sizes and colours of it. */
export interface CounterStyle {
  id: string;
  name: string;
  image: string | null;
  pieces: POSProductLookup[];
  /** Pieces that can be sold now, of all sizes. */
  left: number;
  from: number;
  to: number;
}

export const stockOf = (piece: POSProductLookup): number => (piece.is_active ? Math.max(0, Number(piece.available_quantity) || 0) : 0);

export function groupStyles(pieces: POSProductLookup[]): CounterStyle[] {
  const styles = new Map<string, CounterStyle>();
  for (const piece of pieces) {
    const price = Number(piece.unit_price);
    const style = styles.get(piece.product_id) ?? { id: piece.product_id, name: piece.product_name, image: null, pieces: [], left: 0, from: price, to: price };
    style.image ??= piece.image_url;
    style.pieces.push(piece);
    style.left += stockOf(piece);
    style.from = Math.min(style.from, price);
    style.to = Math.max(style.to, price);
    styles.set(piece.product_id, style);
  }
  return [...styles.values()];
}

/** What Enter means, and so what a scanner means: the piece with exactly this
 * barcode or SKU, or the only piece found. Anything less certain adds nothing. */
export function scanned(pieces: POSProductLookup[], typed: string): POSProductLookup | null {
  const code = typed.trim().toLowerCase();
  const exact = pieces.find((p) => p.barcode === typed.trim() || p.sku.toLowerCase() === code);
  return exact ?? (pieces.length === 1 ? pieces[0] : null);
}

/** 2.0000 is 2, 1.5000 is 1.5. */
export function plainQuantity(quantity: string | number): string {
  const n = Number(quantity);
  return Number.isFinite(n) ? String(Math.round(n * 100) / 100) : String(quantity);
}
