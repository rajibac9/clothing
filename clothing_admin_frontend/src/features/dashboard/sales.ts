import { addDays, endOfWeek, format, max, min, startOfWeek, subDays } from "date-fns";

import type { Column } from "@/components/charts/ColumnChart";

export const RANGES = [
  { key: "7", label: "Last 7 days", days: 7 },
  { key: "30", label: "Last 30 days", days: 30 },
  { key: "90", label: "Last 90 days", days: 90 },
];

export interface TrendRow {
  date: string;
  sales: string | number;
  orders: number;
}

const iso = (d: Date) => format(d, "yyyy-MM-dd");

/** What to ask the server for. Ninety separate days can't be read: weeks can. */
export function trendQuery(days: number, today = new Date()) {
  return { date_from: iso(subDays(today, days - 1)), date_to: iso(today), group_by: days > 31 ? "week" : "day" };
}

/** The server leaves out days without a sale. On a chart they are a gap. */
export function trendColumns(rows: TrendRow[], days: number, today = new Date()): Column[] {
  const byDate = new Map(rows.map((r) => [String(r.date).slice(0, 10), r]));
  const first = subDays(today, days - 1);
  const weekly = days > 31;
  const columns: Column[] = [];
  for (let at = weekly ? startOfWeek(first, { weekStartsOn: 1 }) : first; at <= today; at = addDays(at, weekly ? 7 : 1)) {
    const row = byDate.get(iso(at));
    const orders = row?.orders ?? 0;
    const from = max([at, first]);
    const to = min([endOfWeek(at, { weekStartsOn: 1 }), today]);
    columns.push({
      key: iso(at),
      label: format(from, "MMM d"),
      name: weekly ? `${format(from, "MMM d")} to ${format(to, "MMM d")}` : format(at, "EEEE, MMM d"),
      value: Number(row?.sales ?? 0),
      note: `${orders} ${orders === 1 ? "order" : "orders"}`,
    });
  }
  return columns;
}
