import { useQuery } from "@tanstack/react-query";
import { useState } from "react";

import { customersApi } from "@/api/services/customers";
import { FieldWrapper } from "@/components/ui/Field";
import { useDebouncedValue } from "@/hooks/useDebouncedValue";

interface CustomerPickerProps {
  label?: string;
  value: { id: string; name: string } | null;
  onChange: (customer: { id: string; name: string } | null) => void;
  error?: string;
  hint?: string;
}

/** Same server-searched pattern as ProductPicker (spec section 68) --
 * never loads the full customer list into the browser just to pick one
 * for a sale. `onChange(null)` is a valid, deliberate choice here (a
 * walk-in customer), unlike a product line which always needs one. */
export function CustomerPicker({ label = "Customer", value, onChange, error, hint }: CustomerPickerProps) {
  const [query, setQuery] = useState("");
  const debounced = useDebouncedValue(query, 300);

  const { data } = useQuery({
    queryKey: ["customer-picker", debounced],
    queryFn: () => customersApi.list({ search: debounced, page_size: 8 }),
    enabled: debounced.length >= 2,
  });

  if (value) {
    return (
      <FieldWrapper label={label} error={error} hint={hint}>
        <div className="flex items-center justify-between rounded-lg border border-slate-300 bg-slate-50 px-3 py-2 text-sm">
          <span className="text-slate-900">{value.name}</span>
          <button type="button" onClick={() => onChange(null)} className="text-xs font-medium text-brand-600 hover:underline">
            Change
          </button>
        </div>
      </FieldWrapper>
    );
  }

  return (
    <FieldWrapper label={label} error={error} hint={hint ?? "Leave blank for a walk-in customer"}>
      <div className="relative">
        <input
          type="text"
          value={query}
          onChange={(e) => setQuery(e.target.value)}
          placeholder="Search by name, phone, or customer #..."
          className="h-10 w-full rounded-lg border border-slate-300 px-3 text-sm focus-visible:border-brand-500"
        />
        {debounced.length >= 2 && !!data?.results.length && (
          <div className="absolute z-20 mt-1 w-full rounded-lg border border-slate-200 bg-surface py-1 shadow-lg">
            {data.results.map((c) => (
              <button
                key={c.id}
                type="button"
                onClick={() => {
                  onChange({ id: c.id, name: c.display_name });
                  setQuery("");
                }}
                className="flex w-full flex-col items-start px-3 py-1.5 text-left hover:bg-slate-50"
              >
                <span className="text-sm text-slate-900">{c.display_name}</span>
                <span className="text-xs text-slate-400">{c.customer_number}{c.phone ? ` · ${c.phone}` : ""}</span>
              </button>
            ))}
          </div>
        )}
      </div>
    </FieldWrapper>
  );
}
