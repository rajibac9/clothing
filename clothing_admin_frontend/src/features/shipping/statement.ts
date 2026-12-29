import type { CashParcel, NewStatement, Shortfall } from "@/types/cash";
import { paisa, rupees } from "@/utils/money";

/** What was typed for one parcel of a statement. */
export interface Line {
  received: string;
  fee: string;
  shortfall: Shortfall;
}

export const SHORTFALLS: { value: Shortfall; label: string }[] = [
  { value: "owed", label: "They still owe it" },
  { value: "lost", label: "They lost it: the shop's loss" },
  { value: "direct", label: "The shopper paid the shop" },
];

/** Most lines are right as they are: all the cash, at the price we were told. */
export const expected = (p: CashParcel): Line => ({ received: p.cash_due, fee: p.fee_expected, shortfall: "" });

export const shortBy = (p: CashParcel, line: Line) => (paisa(p.cash_due) ?? 0) - (paisa(line.received) ?? 0);

export function problemOf(p: CashParcel, line: Line): string | null {
  const received = paisa(line.received);
  if (received === null || paisa(line.fee) === null) return "Enter amounts in rupees.";
  if (received > (paisa(p.cash_due) ?? 0)) return "More than they owe for it.";
  if (shortBy(p, line) > 0 && !line.shortfall) return "Say what happened to the rest.";
  return null;
}

/** The parcels whose number, or our reference, stands anywhere in text copied from their statement. */
export function named(text: string, parcels: CashParcel[]): CashParcel[] {
  const words = new Set(text.toUpperCase().split(/[\s,;|"'()]+/));
  return parcels.filter((p) => [p.courier_order_id, p.reference].some((n) => n && words.has(n.toUpperCase())));
}

export function sums(lines: Line[]) {
  const total = (key: "received" | "fee") => lines.reduce((sum, l) => sum + (paisa(l[key]) ?? 0), 0);
  const [received, fees] = [total("received"), total("fee")];
  return { received: rupees(received), fees: rupees(fees), net: rupees(received - fees) };
}

export const toLines = (chosen: Record<string, Line>): NewStatement["lines"] =>
  Object.entries(chosen).map(([shipment, l]) => ({ shipment, received: rupees(paisa(l.received) ?? 0), fee: rupees(paisa(l.fee) ?? 0), shortfall: l.shortfall }));
