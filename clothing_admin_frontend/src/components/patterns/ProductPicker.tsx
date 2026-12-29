import { useQuery } from "@tanstack/react-query";
import { ArrowLeft, Layers, Package, Search } from "lucide-react";
import { useState } from "react";

import { productsApi, variantsApi } from "@/api/services/products";
import { FieldWrapper } from "@/components/ui/Field";
import { getColorSwatchStyle, isColorAttribute } from "@/features/products/colorSwatches";
import { useDebouncedValue } from "@/hooks/useDebouncedValue";
import type { Product } from "@/types/products";
import { formatMoney, resolveMediaUrl } from "@/utils/format";

export interface PickedProductOrVariant {
  id: string;
  name: string;
  variant_id?: string | null;
  sku?: string;
  selling_price?: string;
  cost_price?: string;
  image_url?: string | null;
  attributes?: { attribute_name: string; option_value: string }[];
}

export type PickedProduct = PickedProductOrVariant;

interface ProductPickerProps {
  label?: string;
  value: PickedProductOrVariant | null;
  onChange: (product: PickedProductOrVariant | null) => void;
  error?: string;
}

/** A searchable product & variant picker backed by the real product/variant
 * endpoints. When a product with variants (Size/Color) is chosen, prompts
 * the user to pick the exact variant with color swatches and selling price. */
export function ProductPicker({ label = "Product / Variant", value, onChange, error }: ProductPickerProps) {
  const [query, setQuery] = useState("");
  const [pendingParent, setPendingParent] = useState<Product | null>(null);
  const debounced = useDebouncedValue(query, 250);

  const { data, isFetching } = useQuery({
    queryKey: ["product-picker", debounced],
    queryFn: () => productsApi.list({ search: debounced, status: "active", page_size: 8 }),
    enabled: debounced.length >= 1 && !pendingParent,
  });

  const variantsQuery = useQuery({
    queryKey: ["product-picker-variants", pendingParent?.id],
    queryFn: () => variantsApi.list({ product: pendingParent!.id, page_size: 100 }),
    enabled: Boolean(pendingParent),
  });

  if (value) {
    const colorAttr = value.attributes?.find((a) => isColorAttribute(a.attribute_name));
    const swatch = colorAttr ? getColorSwatchStyle(colorAttr.option_value) : null;

    return (
      <FieldWrapper label={label} error={error}>
        <div className="flex items-center justify-between gap-2 rounded-lg border border-brand-200 bg-brand-50/40 px-3 py-2 text-sm">
          <div className="flex min-w-0 items-center gap-2.5">
            {value.image_url ? (
              <img
                src={resolveMediaUrl(value.image_url)}
                alt={value.name}
                className="h-7 w-7 shrink-0 rounded object-cover"
              />
            ) : (
              <div className="flex h-7 w-7 shrink-0 items-center justify-center rounded bg-surface ring-1 ring-slate-200">
                <Package className="h-3.5 w-3.5 text-slate-400" />
              </div>
            )}
            <div className="min-w-0">
              <div className="flex items-center gap-1.5">
                {swatch && (
                  <span
                    className={`h-2.5 w-2.5 shrink-0 rounded-full ${swatch.isLight ? "border border-slate-300" : ""}`}
                    style={{ background: swatch.background }}
                  />
                )}
                <span className="truncate font-medium text-slate-900">{value.name}</span>
              </div>
              {value.sku && <span className="font-mono text-[11px] text-slate-500">{value.sku}</span>}
            </div>
          </div>
          <button
            type="button"
            onClick={() => {
              setPendingParent(null);
              onChange(null);
            }}
            className="shrink-0 text-xs font-semibold text-brand-600 hover:underline"
          >
            Change
          </button>
        </div>
      </FieldWrapper>
    );
  }

  if (pendingParent) {
    const variants = (variantsQuery.data?.results ?? []).filter((v) => v.status === "active");
    return (
      <FieldWrapper label={`${label} — Select Size / Color for "${pendingParent.name}"`} error={error}>
        <div className="rounded-xl border border-brand-200 bg-brand-50/30 p-3">
          <div className="mb-2.5 flex items-center justify-between">
            <span className="flex items-center gap-1.5 text-xs font-semibold text-slate-800">
              <Layers className="h-3.5 w-3.5 text-brand-600" /> Choose Size &amp; Color:
            </span>
            <button
              type="button"
              onClick={() => setPendingParent(null)}
              className="inline-flex items-center gap-1 text-xs font-medium text-slate-500 hover:text-slate-800"
            >
              <ArrowLeft className="h-3 w-3" /> Back to search
            </button>
          </div>
          {variantsQuery.isLoading ? (
            <p className="py-2 text-xs text-slate-500">Loading sizes &amp; colors...</p>
          ) : variants.length === 0 ? (
            <div className="flex items-center justify-between text-xs text-slate-600">
              <span>No active variants found on this style.</span>
              <button
                type="button"
                onClick={() => {
                  onChange({
                    id: pendingParent.id,
                    name: pendingParent.name,
                    sku: pendingParent.sku,
                    selling_price: pendingParent.selling_price,
                    cost_price: pendingParent.cost_price,
                    image_url: pendingParent.primary_image?.image_url ?? null,
                  });
                  setPendingParent(null);
                }}
                className="font-semibold text-brand-600 hover:underline"
              >
                Use Base Style
              </button>
            </div>
          ) : (
            <div className="grid max-h-52 grid-cols-1 gap-1.5 overflow-y-auto sm:grid-cols-2">
              {variants.map((v) => {
                const colorAttr = v.attributes.find(
                  (a) => isColorAttribute(a.attribute_code) || isColorAttribute(a.attribute_name),
                );
                const swatch = colorAttr ? getColorSwatchStyle(colorAttr.option_value) : null;
                return (
                  <button
                    key={v.id}
                    type="button"
                    onClick={() => {
                      onChange({
                        id: pendingParent.id,
                        variant_id: v.id,
                        name: v.display_name,
                        sku: v.sku,
                        selling_price: v.effective_selling_price || pendingParent.selling_price,
                        cost_price: v.effective_cost_price ?? pendingParent.cost_price,
                        image_url: v.primary_image?.image_url ?? pendingParent.primary_image?.image_url ?? null,
                        attributes: v.attributes.map((a) => ({
                          attribute_name: a.attribute_name,
                          option_value: a.option_value,
                        })),
                      });
                      setPendingParent(null);
                      setQuery("");
                    }}
                    className="flex items-center justify-between gap-2 rounded-lg border border-slate-200 bg-surface px-2.5 py-2 text-left transition-colors hover:border-brand-400 hover:bg-brand-50/40"
                  >
                    <div className="flex min-w-0 items-center gap-2">
                      {swatch && (
                        <span
                          className={`h-3 w-3 shrink-0 rounded-full ${swatch.isLight ? "border border-slate-300" : ""}`}
                          style={{ background: swatch.background }}
                        />
                      )}
                      <div className="min-w-0">
                        <p className="truncate text-xs font-semibold text-slate-900">
                          {v.attributes.map((a) => a.option_value).join(" / ") || v.display_name}
                        </p>
                        <p className="truncate font-mono text-[10px] text-slate-400">{v.sku}</p>
                      </div>
                    </div>
                    <span className="shrink-0 text-xs font-semibold text-slate-700">
                      {formatMoney(v.effective_selling_price || pendingParent.selling_price)}
                    </span>
                  </button>
                );
              })}
            </div>
          )}
        </div>
      </FieldWrapper>
    );
  }

  return (
    <FieldWrapper label={label} error={error}>
      <div className="relative">
        <Search className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-slate-400" />
        <input
          type="text"
          value={query}
          onChange={(e) => setQuery(e.target.value)}
          placeholder="Search style name, SKU, or scan barcode..."
          className="h-10 w-full rounded-lg border border-slate-300 bg-surface pl-9 pr-3 text-sm focus:border-brand-500 focus:outline-none focus:ring-2 focus:ring-brand-500/20"
        />
        {debounced.length >= 1 && (
          <div className="absolute z-30 mt-1 w-full overflow-hidden rounded-xl border border-slate-200 bg-surface py-1 shadow-xl">
            {isFetching && !(data?.results?.length) ? (
              <p className="px-3 py-2 text-xs text-slate-400">Searching catalog...</p>
            ) : !data?.results?.length ? (
              <p className="px-3 py-2 text-xs text-slate-500">No active styles found for "{debounced}".</p>
            ) : (
              data.results.map((p) => (
                <button
                  key={p.id}
                  type="button"
                  onClick={() => {
                    if (p.has_variants) {
                      setPendingParent(p);
                    } else {
                      onChange({
                        id: p.id,
                        name: p.name,
                        sku: p.sku,
                        selling_price: p.selling_price,
                        cost_price: p.cost_price,
                        image_url: p.primary_image?.image_url ?? null,
                      });
                      setQuery("");
                    }
                  }}
                  className="flex w-full items-center gap-2.5 px-3 py-2 text-left transition-colors hover:bg-slate-50"
                >
                  {p.primary_image ? (
                    <img
                      src={resolveMediaUrl(p.primary_image.image_url)}
                      alt={p.name}
                      className="h-9 w-9 shrink-0 rounded-md border border-slate-200 object-cover"
                    />
                  ) : (
                    <div className="flex h-9 w-9 shrink-0 items-center justify-center rounded-md bg-slate-100">
                      <Package className="h-4 w-4 text-slate-400" />
                    </div>
                  )}
                  <div className="min-w-0 flex-1">
                    <div className="flex items-center gap-1.5">
                      <p className="truncate text-sm font-medium text-slate-900">{p.name}</p>
                      {p.has_variants && (
                        <span className="shrink-0 rounded bg-brand-50 px-1.5 py-0.5 text-[10px] font-semibold text-brand-700">
                          Size / Color
                        </span>
                      )}
                    </div>
                    <p className="truncate font-mono text-xs text-slate-400">{p.sku}</p>
                  </div>
                  <span className="shrink-0 text-xs font-semibold text-slate-700">
                    {formatMoney(p.selling_price)}
                  </span>
                </button>
              ))
            )}
          </div>
        )}
      </div>
    </FieldWrapper>
  );
}
