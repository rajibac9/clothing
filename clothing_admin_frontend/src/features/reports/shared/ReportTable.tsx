import { ArrowDown, ArrowUp } from "lucide-react";
import { useState } from "react";

import type { Row } from "@/api/services/reports";
import { Alert } from "@/components/ui/Alert";
import { Button } from "@/components/ui/Button";
import { EmptyState } from "@/components/ui/EmptyState";
import { Amount } from "@/components/ui/Figures";
import { TableSkeleton } from "@/components/ui/Skeleton";
import { friendlyErrorMessage } from "@/utils/apiError";
import { cn } from "@/utils/cn";
import { formatDate, formatMoney, formatNumber } from "@/utils/format";

export interface ReportColumn {
  key: string;
  label: string;
  /** `piece` writes the name, with its size and color under it. */
  kind?: "text" | "piece" | "money" | "count" | "percent" | "days" | "date";
  /** Left out while every row says nothing or zero. */
  quiet?: boolean;
  /** Its size against the largest row is drawn beside it. */
  bar?: boolean;
  words?: Record<string, string>;
}

const FIRST = 50;
const ofNumbers = (c: ReportColumn) => !!c.kind && !["text", "piece", "date"].includes(c.kind);
const missing = (v: unknown) => v === null || v === undefined || v === "";

/** "Boxy tee - Kalo / S" is a piece whose size and color are written on their own line. */
export function pieceWords(row: Row): { name: string; options: string } {
  const options = [row.color, row.size].filter(Boolean).join(" / ");
  const name = String(row.base_product_name || row.product_name || "A deleted product");
  if (row.base_product_name) return { name, options };
  const cut = name.lastIndexOf(" - ");
  if (cut < 1) return { name, options };
  if (!options) return { name: name.slice(0, cut), options: name.slice(cut + 3) };
  return { name: name.endsWith(` - ${options}`) ? name.slice(0, cut) : name, options };
}

export function figureText(kind: ReportColumn["kind"], value: unknown): string {
  if (missing(value)) return "-";
  if (kind === "money") return formatMoney(value as number);
  if (kind === "percent") return `${formatNumber(Math.round(Number(value) * 10) / 10)}%`;
  if (kind === "days") return `${formatNumber(Math.round(Number(value)))} ${Math.round(Number(value)) === 1 ? "day" : "days"}`;
  if (kind === "count") return formatNumber(value as number);
  if (kind === "date") return formatDate(String(value));
  return String(value);
}

/** Rows with nothing to say about a column stay last whichever way it is sorted. */
export function sortRows(rows: Row[], column: ReportColumn, down: boolean): Row[] {
  const value = (r: Row) => (column.kind === "piece" ? pieceWords(r).name : r[column.key]);
  return [...rows].sort((a, b) => {
    const [x, y] = [value(a), value(b)];
    if (missing(x) || missing(y)) return Number(missing(x)) - Number(missing(y));
    const by = ofNumbers(column) ? Number(x) - Number(y) : String(x).localeCompare(String(y), undefined, { numeric: true });
    return down ? -by : by;
  });
}

interface ReportTableProps {
  rows: Row[] | undefined;
  columns: ReportColumn[];
  error?: unknown;
  empty: string;
  /** The column it is sorted by at first. A leading "-" is largest first. */
  sort?: string;
}

export function ReportTable({ rows, columns, error, empty, sort }: ReportTableProps) {
  const [by, setBy] = useState(sort ?? "");
  const [all, setAll] = useState(false);

  if (error) return <Alert variant="danger">{friendlyErrorMessage(error)}</Alert>;
  if (!rows) return <TableSkeleton cols={4} rows={6} />;
  if (!rows.length) return <EmptyState title={empty} />;

  const shown = columns.filter((c) => !c.quiet || rows.some((r) => !missing(r[c.key]) && Number(r[c.key]) !== 0));
  const down = by.startsWith("-");
  const sorted = columns.find((c) => c.key === by.replace(/^-/, ""));
  const ordered = sorted ? sortRows(rows, sorted, down) : rows;
  const barred = columns.find((c) => c.bar);
  const largest = barred ? Math.max(0, ...rows.map((r) => Number(r[barred.key]) || 0)) : 0;

  return (
    <>
      <div className="-mx-4 overflow-x-auto px-4 sm:-mx-5 sm:px-5" tabIndex={0} role="region" aria-label="Report">
        <table className="w-full text-left text-sm">
          <thead className="border-b border-slate-200 text-[13px] text-slate-500">
            <tr>
              {shown.map((c) => {
                const here = sorted?.key === c.key;
                const Arrow = down ? ArrowDown : ArrowUp;
                return (
                  <th key={c.key} aria-sort={here ? (down ? "descending" : "ascending") : undefined} className={cn("py-1 pr-5 font-medium last:pr-0", ofNumbers(c) && "text-right")}>
                    <button
                      type="button"
                      onClick={() => setBy(here ? (down ? c.key : `-${c.key}`) : ofNumbers(c) || c.kind === "date" ? `-${c.key}` : c.key)}
                      className={cn("inline-flex h-8 items-center gap-1 rounded whitespace-nowrap hover:text-slate-900", ofNumbers(c) && "flex-row-reverse", here && "text-slate-900")}
                    >
                      {c.label}
                      {here && <Arrow aria-hidden className="h-3.5 w-3.5" />}
                    </button>
                  </th>
                );
              })}
            </tr>
          </thead>
          <tbody className="divide-y divide-slate-100">
            {(all ? ordered : ordered.slice(0, FIRST)).map((row, i) => (
              <tr key={i}>
                {shown.map((c, at) => (
                  <td key={c.key} className={cn("py-2.5 pr-5 last:pr-0", ofNumbers(c) ? "text-right whitespace-nowrap" : at === 0 ? "min-w-44 text-slate-900" : "whitespace-nowrap text-slate-600")}>
                    <Cell row={row} column={c} largest={largest} />
                  </td>
                ))}
              </tr>
            ))}
          </tbody>
        </table>
      </div>
      {!all && ordered.length > FIRST && (
        <div className="mt-4 flex items-center justify-center gap-3 text-[13px] text-slate-500">
          {FIRST} of {formatNumber(ordered.length)}
          <Button size="sm" variant="outline" onClick={() => setAll(true)}>
            Show all
          </Button>
        </div>
      )}
    </>
  );
}

function Cell({ row, column, largest }: { row: Row; column: ReportColumn; largest: number }) {
  const value = row[column.key];
  if (column.kind === "piece") {
    const { name, options } = pieceWords(row);
    return (
      <>
        <p className="font-medium text-slate-900">{name}</p>
        {options && <p className="text-[13px] text-slate-500">{options}</p>}
      </>
    );
  }
  if (column.words) return <>{column.words[String(value)] ?? String(value ?? "-").replace(/_/g, " ")}</>;
  const text = figureText(column.kind, value);
  if (!column.bar) return ofNumbers(column) && Number(value) === 0 ? <span className="text-slate-500">{text}</span> : <>{text}</>;
  return (
    <span className="flex items-center justify-end gap-3">
      <span aria-hidden className="hidden h-1.5 w-24 rounded-full bg-slate-100 md:block">
        <span className="block h-full rounded-full bg-primary" style={{ width: `${largest > 0 ? Math.max(0, (Number(value) / largest) * 100) : 0}%` }} />
      </span>
      <span className="font-medium text-slate-900 md:min-w-24">
        <Amount>{text}</Amount>
      </span>
    </span>
  );
}
