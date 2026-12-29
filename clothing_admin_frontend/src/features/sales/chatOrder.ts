import type { ChatOrderForm, NewChatOrder } from "@/types/chatOrders";
import type { PickedProduct } from "@/components/patterns/ProductPicker";
import { paisa, rupees } from "@/utils/money";

/** One place the courier goes to, and what the shop charges there. */
export interface Place {
  label: string;
  branch: string;
  area: string;
  municipality: string;
  district: string;
  fee: string;
}

export interface Item {
  product: PickedProduct;
  quantity: number;
  /** What they agreed on; starts as the list price. */
  price: string;
}

export interface Draft {
  source: string;
  phone: string;
  name: string;
  collects: boolean;
  place: Place | null;
  tole: string;
  landmark: string;
  items: Item[];
  /** Empty: what the shop charges for the area. */
  fee: string;
  discount: string;
  paid: string;
  paidWith: string;
  paidReference: string;
  note: string;
}

export const EMPTY: Draft = {
  source: "", phone: "", name: "", collects: false, place: null, tole: "", landmark: "", items: [], fee: "", discount: "", paid: "", paidWith: "", paidReference: "", note: "",
};

const MOBILE = /^(?:00977|\+?977)?(9[678]\d{8})$/;
export const mobile = (typed: string) => MOBILE.exec(typed.replace(/[\s().-]/g, ""))?.[1] ?? null;

export const places = (form: ChatOrderForm): Place[] =>
  form.areas.flatMap((d) =>
    d.branches.flatMap((b) =>
      b.areas.map(([area]) => ({
        label: [area, area.toLowerCase() === b.town.toLowerCase() ? "" : b.town, d.name].filter(Boolean).join(", "),
        branch: b.name, area, municipality: b.town || d.name, district: d.name, fee: b.fee == null ? "" : rupees(paisa(String(b.fee)) ?? 0),
      })),
    ),
  );

/** Every word typed must start a word of the place. A place that starts with the text comes first. */
export function findPlaces(all: Place[], typed: string, limit = 8): Place[] {
  const words = typed.toLowerCase().split(/[\s,]+/).filter(Boolean);
  if (!words.length) return [];
  const hits = all.filter((p) => {
    const parts = p.label.toLowerCase().split(/[\s,()/-]+/);
    return words.every((w) => parts.some((part) => part.startsWith(w)));
  });
  const first = (p: Place) => (p.area.toLowerCase().startsWith(words[0]) ? 0 : 1);
  return hits.sort((a, b) => first(a) - first(b) || a.label.length - b.label.length).slice(0, limit);
}

export const feeOf = (d: Draft) => (d.collects ? "0" : d.fee || d.place?.fee || "");

/** What the server will work out too; shown so staff can say it to the customer. Null while something is not an amount. */
export function totals(d: Draft): { goods: number; total: number; left: number } | null {
  const prices = d.items.map((i) => paisa(i.price));
  const [fee, discount, paid] = [feeOf(d), d.discount, d.paid].map((v) => paisa(v || "0"));
  if (prices.includes(null) || fee === null || discount === null || paid === null) return null;
  const goods = d.items.reduce((sum, i, n) => sum + i.quantity * prices[n]!, 0);
  const total = goods - discount + fee;
  return { goods, total, left: total - paid };
}

/** What still stops it, in the order of the screen. */
export function missing(d: Draft): string | null {
  if (!d.source) return "Say where they ordered.";
  if (!mobile(d.phone)) return "Enter their mobile number.";
  if (!d.name.trim()) return "Enter their name.";
  if (!d.collects && !d.place) return "Choose where it goes.";
  if (!d.collects && !d.tole.trim()) return "Enter their street or tole.";
  if (!d.items.length) return "Add what they want.";
  if (!d.collects && !feeOf(d)) return "Enter the delivery fee.";
  const sums = totals(d);
  if (!sums) return "One of the amounts is not in rupees.";
  if (sums.total - (paisa(feeOf(d)) ?? 0) < 0) return "The discount is more than the goods cost.";
  if (sums.left < 0) return "They can't have paid more than the total.";
  if ((paisa(d.paid || "0") ?? 0) > 0 && !d.paidWith) return "Say how they paid.";
  return null;
}

export function toOrder(d: Draft, requestKey: string): NewChatOrder {
  return {
    request_key: requestKey, source: d.source, name: d.name.trim(), phone: mobile(d.phone) ?? d.phone,
    address: d.collects || !d.place ? null : { branch: d.place.branch, area: d.place.area, municipality: d.place.municipality, tole: d.tole.trim(), landmark: d.landmark.trim() },
    lines: d.items.map(({ product, quantity, price }) => ({
      ...(product.variant_id ? { variant_id: product.variant_id } : { product_id: product.id }),
      quantity,
      // only a price somebody changed needs the right to change it
      ...(paisa(price) !== paisa(product.selling_price ?? "") ? { unit_price: rupees(paisa(price) ?? 0) } : {}),
    })),
    delivery_fee: d.collects ? null : d.fee.trim() || null,
    discount: d.discount || "0", paid_amount: d.paid || "0", paid_with: d.paidWith || null, paid_reference: d.paidReference.trim(), note: d.note.trim(),
  };
}
