import type { ReactNode } from "react";

import { Input, Select } from "@/components/ui/Field";

export interface ReportPeriod {
  period: string;
  date_from: string;
  date_to: string;
}

const PRESET_OPTIONS = [
  { value: "today", label: "Today" },
  { value: "yesterday", label: "Yesterday" },
  { value: "this_week", label: "This week" },
  { value: "last_week", label: "Last week" },
  { value: "this_month", label: "This month" },
  { value: "last_month", label: "Last month" },
  { value: "this_quarter", label: "This quarter" },
  { value: "last_quarter", label: "Last quarter" },
  { value: "this_year", label: "This year" },
  { value: "last_year", label: "Last year" },
  { value: "custom", label: "Choose the days" },
];

/** The filters of a report, in one row of equal fields. */
export function FilterRow({ children }: { children: ReactNode }) {
  return <div className="grid grid-cols-2 items-end gap-3 sm:grid-cols-[repeat(auto-fill,minmax(10.5rem,1fr))]">{children}</div>;
}

/** Mirrors apps.reports.dates.PRESETS exactly (spec section 34's own
 * date-range filter) -- the same preset vocabulary the backend itself
 * resolves, never a client-side reimplementation of "this month". */
export function PeriodFilter({ value, onChange }: { value: ReportPeriod; onChange: (next: ReportPeriod) => void }) {
  return (
    <>
      <Select
        label="Days"
        options={PRESET_OPTIONS}
        value={value.period}
        onChange={(e) => onChange({ ...value, period: e.target.value })}
      />
      {value.period === "custom" && (
        <>
          <Input label="From" type="date" value={value.date_from} onChange={(e) => onChange({ ...value, date_from: e.target.value })} />
          <Input label="To" type="date" value={value.date_to} onChange={(e) => onChange({ ...value, date_to: e.target.value })} />
        </>
      )}
    </>
  );
}

export function periodToParams(p: ReportPeriod): Record<string, string | undefined> {
  return {
    period: p.period === "custom" ? undefined : p.period,
    date_from: p.period === "custom" ? p.date_from || undefined : undefined,
    date_to: p.period === "custom" ? p.date_to || undefined : undefined,
  };
}

export const DEFAULT_PERIOD: ReportPeriod = { period: "this_month", date_from: "", date_to: "" };
