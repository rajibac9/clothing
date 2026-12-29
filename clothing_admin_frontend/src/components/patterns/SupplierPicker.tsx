import { useQuery } from "@tanstack/react-query";
import { useState } from "react";

import { suppliersApi } from "@/api/services/customers";
import { FieldWrapper } from "@/components/ui/Field";
import { useDebouncedValue } from "@/hooks/useDebouncedValue";

interface SupplierPickerProps {
  value: { id: string; name: string } | null;
  onChange: (supplier: { id: string; name: string } | null) => void;
  error?: string;
}

export function SupplierPicker({ value, onChange, error }: SupplierPickerProps) {
  const [query, setQuery] = useState("");
  const debounced = useDebouncedValue(query, 300);

  const { data } = useQuery({
    queryKey: ["supplier-picker", debounced],
    queryFn: () => suppliersApi.list({ search: debounced, page_size: 8 }),
    enabled: debounced.length >= 2,
  });

  if (value) {
    return (
      <FieldWrapper label="Supplier" error={error} required>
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
    <FieldWrapper label="Supplier" error={error} required>
      <div className="relative">
        <input
          type="text"
          value={query}
          onChange={(e) => setQuery(e.target.value)}
          placeholder="Search by name or code..."
          className="h-10 w-full rounded-lg border border-slate-300 px-3 text-sm focus-visible:border-brand-500"
        />
        {debounced.length >= 2 && !!data?.results.length && (
          <div className="absolute z-20 mt-1 w-full rounded-lg border border-slate-200 bg-surface py-1 shadow-lg">
            {data.results.map((s) => (
              <button
                key={s.id}
                type="button"
                onClick={() => {
                  onChange({ id: s.id, name: s.name });
                  setQuery("");
                }}
                className="flex w-full flex-col items-start px-3 py-1.5 text-left hover:bg-slate-50"
              >
                <span className="text-sm text-slate-900">{s.name}</span>
                <span className="text-xs text-slate-400">{s.code}</span>
              </button>
            ))}
          </div>
        )}
      </div>
    </FieldWrapper>
  );
}
