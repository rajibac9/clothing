import { format, formatDistanceToNow, parseISO } from "date-fns";

/**
 * Currency formatting only -- values themselves always come from the API
 * as decimal-safe strings/numbers already computed by the backend
 * (Phase 26 spec section 72). This never re-derives a total; it only
 * renders one the server already calculated.
 */
export function formatMoney(value: string | number, currency = "NPR"): string {
  const amount = typeof value === "string" ? Number(value) : value;
  if (Number.isNaN(amount)) return "-";
  try {
    return new Intl.NumberFormat("en-US", {
      style: "currency",
      currency,
      currencyDisplay: "narrowSymbol",
      minimumFractionDigits: 2,
    }).format(amount);
  } catch {
    // An unrecognized/unsupported ISO code (shouldn't happen -- the
    // currency catalog is server-validated) falls back to a plain
    // number rather than throwing and blanking the whole page.
    return `${currency} ${amount.toFixed(2)}`;
  }
}

export function formatNumber(value: string | number): string {
  const n = typeof value === "string" ? Number(value) : value;
  return Number.isNaN(n) ? "-" : new Intl.NumberFormat("en-US").format(n);
}

export function formatDate(value: string | null | undefined, pattern = "MMM d, yyyy"): string {
  if (!value) return "-";
  try {
    return format(parseISO(value), pattern);
  } catch {
    return value;
  }
}

export function formatDateTime(value: string | null | undefined): string {
  return formatDate(value, "MMM d, yyyy h:mm a");
}

export function formatRelative(value: string | null | undefined): string {
  if (!value) return "-";
  try {
    return formatDistanceToNow(parseISO(value), { addSuffix: true });
  } catch {
    return value;
  }
}

export function initials(name: string): string {
  return name
    .split(" ")
    .filter(Boolean)
    .slice(0, 2)
    .map((p) => p[0]?.toUpperCase())
    .join("");
}
