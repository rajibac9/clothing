import { useQuery } from "@tanstack/react-query";
import { useState } from "react";

import { productsApi } from "@/api/services/products";
import { FieldWrapper } from "@/components/ui/Field";
import { useDebouncedValue } from "@/hooks/useDebouncedValue";

interface ProductPickerProps {
  label?: string;
  value: { id: string; name: string } | null;
  onChange: (product: { id: string; name: string } | null) => void;
  error?: string;
}

/** A searchable product picker backed by the real product list endpoint
 * (spec section 68: never load the whole catalog into the browser --
 * always a small, server-searched result set). Used everywhere a form
 * needs to reference one product (stock commands, transfer lines). */
export function ProductPicker({ label = "Product", value, onChange, error }: ProductPickerProps) {
  const [query, setQuery] = useState("");
  const debounced = useDebouncedValue(query, 300);

  const { data } = useQuery({
    queryKey: ["product-picker", debounced],
    queryFn: () => productsApi.list({ search: debounced, page_size: 8 }),
    enabled: debounced.length >= 2,
  });

  if (value) {
    return (
      <FieldWrapper label={label} error={error}>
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
    <FieldWrapper label={label} error={error}>
      <div className="relative">
        <input
          type="text"
          value={query}
          onChange={(e) => setQuery(e.target.value)}
          placeholder="Search by name or SKU..."
          className="h-10 w-full rounded-lg border border-slate-300 px-3 text-sm focus-visible:border-brand-500"
        />
        {debounced.length >= 2 && !!data?.results.length && (
          <div className="absolute z-20 mt-1 w-full rounded-lg border border-slate-200 bg-white py-1 shadow-lg">
            {data.results.map((p) => (
              <button
                key={p.id}
                type="button"
                onClick={() => {
                  onChange({ id: p.id, name: p.name });
                  setQuery("");
                }}
                className="flex w-full flex-col items-start px-3 py-1.5 text-left hover:bg-slate-50"
              >
                <span className="text-sm text-slate-900">{p.name}</span>
                <span className="text-xs text-slate-400">{p.sku}</span>
              </button>
            ))}
          </div>
        )}
      </div>
    </FieldWrapper>
  );
}
