import { Skeleton } from "@/components/ui/Skeleton";
import { EmptyState } from "@/components/ui/EmptyState";
import { Alert } from "@/components/ui/Alert";
import { friendlyErrorMessage } from "@/utils/apiError";
import { cn } from "@/utils/cn";
import { formatMoney } from "@/utils/format";

type ReportRow = Record<string, string | number | boolean | null | undefined>;

function humanizeKey(key: string): string {
  return key
    .replace(/_id$/, "")
    .replace(/_/g, " ")
    .replace(/^./, (c) => c.toUpperCase())
    .replace(/\b(sku|cogs|vat|pos)\b/gi, (w) => w.toUpperCase());
}

// The backend sends bare figures; the name says what each one is.
const MONEY = /(^|_)(sales|revenue|amount|profit|cost|cogs|discounts?|tax|charges|value|expenses?|refund(ed)?|spent|average_order|average_order_value|paid|outstanding|balance|subtotal|cash|salary|assets|liabilities|equity|income)$|cost_of_goods_sold/;
const COUNTS = /(^|_)(orders?|units?|items|count|quantity|points)(_|$)|_sold$|cancelled/;
const PERCENT = /percent|margin|_rate$/;

export function formatFigure(key: string, value: unknown): string {
  const n = typeof value === "number" ? value : typeof value === "string" && /^-?\d+(\.\d+)?$/.test(value) ? Number(value) : null;
  if (n === null) return formatCell(value);
  if (PERCENT.test(key)) return `${new Intl.NumberFormat("en-US", { maximumFractionDigits: 1 }).format(n)}%`;
  if (MONEY.test(key) && !/^(units|items|orders|quantity)/.test(key)) return formatMoney(n);
  if (typeof value === "string" && !COUNTS.test(key) && !value.includes(".")) return value; // a code or a phone number
  return new Intl.NumberFormat("en-US", { maximumFractionDigits: 2 }).format(n);
}
const isFigure = (value: unknown) => typeof value === "number" || (typeof value === "string" && /^-?\d+(\.\d+)?$/.test(value));

function formatCell(value: unknown): string {
  if (value === null || value === undefined || value === "") return "-";
  if (typeof value === "number") return new Intl.NumberFormat("en-US").format(value);
  if (typeof value === "boolean") return value ? "Yes" : "No";
  if (typeof value === "object") {
    const entries = Object.entries(value as Record<string, unknown>);
    if (entries.length === 0) return "-";
    return entries.map(([k, v]) => `${k}: ${String(v)}`).join(", ");
  }
  return String(value);
}

/** A flat dict of scalars (every *_dashboard/*_summary selector in
 * apps.reports returns exactly this shape) rendered as a stat-card grid
 * -- no report-specific component needed for the common case. `period`
 * is always skipped since it's shown by the page's own PeriodFilter. */
export function ReportStatGrid({ data, isLoading, error }: { data: ReportRow | undefined; isLoading: boolean; error?: unknown }) {
  if (isLoading) return <Skeleton className="h-24" />;
  if (error) return <Alert variant="danger">{friendlyErrorMessage(error)}</Alert>;
  if (!data) return <Skeleton className="h-24" />;
  const entries = Object.entries(data).filter(([k]) => k !== "period");
  if (!entries.length) return <EmptyState title="No data for this period" />;

  return (
    <dl className="grid grid-cols-2 gap-x-6 gap-y-5 sm:grid-cols-3 lg:grid-cols-5">
      {entries.map(([key, value]) => (
        <div key={key}>
          <dt className="text-[13px] text-slate-500">{humanizeKey(key)}</dt>
          <dd className="mt-0.5 text-lg font-semibold text-slate-900">{formatFigure(key, value)}</dd>
        </div>
      ))}
    </dl>
  );
}

/** A list of flat-dict rows (every "_report", "top_", and "_by_"
 * selector) rendered as a table whose columns are derived from the
 * first row's own keys -- honest for a generic fallback: every
 * category's own real backend data, displayed without a bespoke column
 * mapping per report. */
export function ReportTable({ data, isLoading, error, emptyTitle = "No results for this period" }: { data: ReportRow[] | undefined; isLoading: boolean; error?: unknown; emptyTitle?: string }) {
  if (isLoading) return <Skeleton className="h-40" />;
  if (error) return <Alert variant="danger">{friendlyErrorMessage(error)}</Alert>;
  if (!data) return <Skeleton className="h-40" />;
  if (!data.length) return <EmptyState title={emptyTitle} />;

  const columns = Object.keys(data[0]).filter((k) => !k.endsWith("_id"));

  return (
    <div className="overflow-x-auto" tabIndex={0} role="region" aria-label="Report">
      <table className="w-full text-left text-sm">
        <thead className="text-xs text-slate-500">
          <tr>{columns.map((c) => <th key={c} className={cn("py-2 pr-4 font-medium whitespace-nowrap", isFigure(data[0][c]) && "text-right")}>{humanizeKey(c)}</th>)}</tr>
        </thead>
        <tbody className="divide-y divide-slate-100">
          {data.map((row, i) => (
            <tr key={i}>
              {columns.map((c) => <td key={c} className={cn("py-2 pr-4", isFigure(row[c]) && "text-right")}>{formatFigure(c, row[c])}</td>)}
            </tr>
          ))}
        </tbody>
      </table>
    </div>
  );
}
