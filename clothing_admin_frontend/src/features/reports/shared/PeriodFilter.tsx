import { Input, Select } from "@/components/ui/Field";

export interface ReportPeriod {
  period: string;
  date_from: string;
  date_to: string;
}

const PRESET_OPTIONS = [
  { value: "today", label: "Today" },
  { value: "yesterday", label: "Yesterday" },
  { value: "this_week", label: "This Week" },
  { value: "last_week", label: "Last Week" },
  { value: "this_month", label: "This Month" },
  { value: "last_month", label: "Last Month" },
  { value: "this_quarter", label: "This Quarter" },
  { value: "last_quarter", label: "Last Quarter" },
  { value: "this_year", label: "This Year" },
  { value: "last_year", label: "Last Year" },
  { value: "custom", label: "Custom Range" },
];

/** Mirrors apps.reports.dates.PRESETS exactly (spec section 34's own
 * date-range filter) -- the same preset vocabulary the backend itself
 * resolves, never a client-side reimplementation of "this month". */
export function PeriodFilter({ value, onChange }: { value: ReportPeriod; onChange: (next: ReportPeriod) => void }) {
  return (
    <div className="flex flex-wrap items-end gap-3">
      <Select
        label="Period"
        options={PRESET_OPTIONS}
        value={value.period}
        onChange={(e) => onChange({ ...value, period: e.target.value })}
        className="w-40"
      />
      {value.period === "custom" && (
        <>
          <Input label="From" type="date" value={value.date_from} onChange={(e) => onChange({ ...value, date_from: e.target.value })} />
          <Input label="To" type="date" value={value.date_to} onChange={(e) => onChange({ ...value, date_to: e.target.value })} />
        </>
      )}
    </div>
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
