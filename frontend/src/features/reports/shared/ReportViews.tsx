import { Hash } from "lucide-react";

import { StatCard } from "@/components/ui/StatCard";
import { Skeleton } from "@/components/ui/Skeleton";
import { EmptyState } from "@/components/ui/EmptyState";
import { Alert } from "@/components/ui/Alert";
import { friendlyErrorMessage } from "@/utils/apiError";

type ReportRow = Record<string, string | number | boolean | null | undefined>;

function humanizeKey(key: string): string {
  return key
    .replace(/_id$/, "")
    .split("_")
    .map((w) => w[0]?.toUpperCase() + w.slice(1))
    .join(" ");
}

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
  if (!data) return null;
  const entries = Object.entries(data).filter(([k]) => k !== "period");
  if (!entries.length) return <EmptyState title="No data for this period" />;

  return (
    <div className="grid grid-cols-2 gap-4 sm:grid-cols-3 lg:grid-cols-4">
      {entries.map(([key, value]) => (
        <StatCard key={key} label={humanizeKey(key)} value={formatCell(value)} icon={Hash} />
      ))}
    </div>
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
  if (!data || !data.length) return <EmptyState title={emptyTitle} />;

  const columns = Object.keys(data[0]).filter((k) => !k.endsWith("_id"));

  return (
    <div className="overflow-x-auto">
      <table className="w-full text-left text-sm">
        <thead className="text-xs uppercase text-slate-400">
          <tr>{columns.map((c) => <th key={c} className="py-1.5 pr-4">{humanizeKey(c)}</th>)}</tr>
        </thead>
        <tbody className="divide-y divide-slate-100">
          {data.map((row, i) => (
            <tr key={i}>
              {columns.map((c) => <td key={c} className="py-1.5 pr-4">{formatCell(row[c])}</td>)}
            </tr>
          ))}
        </tbody>
      </table>
    </div>
  );
}
