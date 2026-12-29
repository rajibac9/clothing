import { format, formatDistanceToNow, parseISO } from "date-fns";

/** Nepal counts in lakhs: 12,34,567. `en-NP` groups in thousands, `en-IN` does it right. */
const GROUPING = "en-IN";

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
    return new Intl.NumberFormat(GROUPING, {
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
  return Number.isNaN(n) ? "-" : new Intl.NumberFormat(GROUPING).format(n);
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

const API_BASE_URL = import.meta.env.VITE_API_BASE_URL ?? "http://localhost:8000/api/v1";
const BACKEND_ORIGIN = API_BASE_URL.replace(/\/api\/v1\/?$/, "");

/**
 * Resolves root-relative media paths returned by the backend (e.g.
 * `/media/tenant/.../file.jpg`) against the backend origin while leaving
 * absolute `http(s)://`, `blob:`, and `data:` URLs untouched.
 */
export function resolveMediaUrl(url: string | null | undefined): string {
  if (!url) return "";
  if (/^(https?:\/\/|blob:|data:)/i.test(url)) return url;
  if (url.startsWith("/")) return `${BACKEND_ORIGIN}${url}`;
  return `${BACKEND_ORIGIN}/${url}`;
}
