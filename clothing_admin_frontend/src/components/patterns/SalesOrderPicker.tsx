import { useQuery } from "@tanstack/react-query";
import { useState } from "react";

import { salesApi } from "@/api/services/sales";
import { FieldWrapper } from "@/components/ui/Field";
import { useDebouncedValue } from "@/hooks/useDebouncedValue";

interface SalesOrderPickerProps {
  value: { id: string; label: string } | null;
  onChange: (order: { id: string; label: string } | null) => void;
  error?: string;
  /** Only orders in these statuses are worth showing (e.g. returns need
   * a confirmed-or-later order) -- filtered client-side over a small,
   * already-searched result set, never the whole order list. */
  statusIn?: string[];
}

export function SalesOrderPicker({ value, onChange, error, statusIn }: SalesOrderPickerProps) {
  const [query, setQuery] = useState("");
  const debounced = useDebouncedValue(query, 300);

  const { data } = useQuery({
    queryKey: ["sales-order-picker", debounced],
    queryFn: () => salesApi.list({ search: debounced, page_size: 8 }),
    enabled: debounced.length >= 2,
  });

  const results = (data?.results ?? []).filter((o) => !statusIn || statusIn.includes(o.status));

  if (value) {
    return (
      <FieldWrapper label="Sales Order" error={error}>
        <div className="flex items-center justify-between rounded-lg border border-slate-300 bg-slate-50 px-3 py-2 text-sm">
          <span className="text-slate-900">{value.label}</span>
          <button type="button" onClick={() => onChange(null)} className="text-xs font-medium text-brand-600 hover:underline">
            Change
          </button>
        </div>
      </FieldWrapper>
    );
  }

  return (
    <FieldWrapper label="Sales Order" error={error} required>
      <div className="relative">
        <input
          type="text"
          value={query}
          onChange={(e) => setQuery(e.target.value)}
          placeholder="Search by order number, customer..."
          className="h-10 w-full rounded-lg border border-slate-300 px-3 text-sm focus-visible:border-brand-500"
        />
        {debounced.length >= 2 && !!results.length && (
          <div className="absolute z-20 mt-1 w-full rounded-lg border border-slate-200 bg-surface py-1 shadow-lg">
            {results.map((o) => (
              <button
                key={o.id}
                type="button"
                onClick={() => {
                  onChange({ id: o.id, label: `${o.order_number} — ${o.customer_name_snapshot || "Walk-in"}` });
                  setQuery("");
                }}
                className="flex w-full flex-col items-start px-3 py-1.5 text-left hover:bg-slate-50"
              >
                <span className="text-sm text-slate-900">{o.order_number}</span>
                <span className="text-xs text-slate-400">{o.customer_name_snapshot || "Walk-in"} · {o.status}</span>
              </button>
            ))}
          </div>
        )}
      </div>
    </FieldWrapper>
  );
}
