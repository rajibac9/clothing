import { useQuery } from "@tanstack/react-query";
import { ArrowLeft, Search } from "lucide-react";
import { useState } from "react";

import { productsApi, variantsApi } from "@/api/services/products";
import { Button } from "@/components/ui/Button";
import { FieldWrapper } from "@/components/ui/Field";
import { Skeleton } from "@/components/ui/Skeleton";
import { getColorSwatchStyle, isColorAttribute } from "@/features/products/colorSwatches";
import { PieceName } from "./PieceName";
import { useDebouncedValue } from "@/hooks/useDebouncedValue";
import type { Product, ProductVariant } from "@/types/products";
import { formatMoney } from "@/utils/format";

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
export function ProductPicker({ label = "Product", value, onChange, error }: ProductPickerProps) {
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

  const choose = (product: Product, variant?: ProductVariant) => {
    onChange({
      id: product.id,
      variant_id: variant?.id,
      name: variant?.display_name ?? product.name,
      sku: variant?.sku ?? product.sku,
      selling_price: variant?.effective_selling_price || product.selling_price,
      cost_price: variant?.effective_cost_price ?? product.cost_price,
      image_url: variant?.primary_image?.image_url ?? product.primary_image?.image_url ?? null,
      attributes: variant?.attributes.map((a) => ({ attribute_name: a.attribute_name, option_value: a.option_value })),
    });
    setPendingParent(null);
    setQuery("");
  };

  if (value) {
    return (
      <FieldWrapper label={label} error={error}>
        <div className="flex items-center justify-between gap-3 rounded-lg border border-slate-300 px-3 py-2">
          <PieceName name={value.name} sku={value.sku} image={value.image_url} />
          <Button type="button" size="sm" variant="ghost" onClick={() => onChange(null)}>
            Change
          </Button>
        </div>
      </FieldWrapper>
    );
  }

  if (pendingParent) {
    const variants = (variantsQuery.data?.results ?? []).filter((v) => v.status === "active");
    return (
      <FieldWrapper label={label} error={error}>
        <div className="rounded-lg border border-slate-300 p-3">
          <div className="mb-3 flex items-center justify-between gap-3">
            <PieceName name={pendingParent.name} options="Which one?" image={pendingParent.primary_image?.image_url} />
            <Button type="button" size="sm" variant="ghost" onClick={() => setPendingParent(null)}>
              <ArrowLeft className="h-3.5 w-3.5" /> Back
            </Button>
          </div>
          {!variantsQuery.data ? (
            <Skeleton className="h-14" />
          ) : variants.length === 0 ? (
            <div className="flex flex-wrap items-center justify-between gap-2 text-sm text-slate-600">
              <span>None of its sizes is on sale now.</span>
              <Button type="button" size="sm" variant="outline" onClick={() => choose(pendingParent)}>
                Add it without a size
              </Button>
            </div>
          ) : (
            <div className="grid max-h-72 grid-cols-2 gap-2 overflow-y-auto sm:grid-cols-3">
              {variants.map((v) => {
                const color = v.attributes.find((a) => isColorAttribute(a.attribute_code) || isColorAttribute(a.attribute_name));
                const swatch = color ? getColorSwatchStyle(color.option_value) : null;
                return (
                  <button
                    key={v.id}
                    type="button"
                    onClick={() => choose(pendingParent, v)}
                    className="flex flex-col items-start gap-0.5 rounded-lg border border-slate-300 px-3 py-2 text-left transition-colors hover:border-brand-500 hover:bg-brand-50"
                  >
                    <span className="flex items-center gap-1.5 text-sm font-semibold text-slate-900">
                      {swatch && <span aria-hidden className="h-3 w-3 shrink-0 rounded-full border border-slate-300" style={{ background: swatch.background }} />}
                      {v.attributes.map((a) => a.option_value).join(" / ") || "One size"}
                    </span>
                    <span className="text-[13px] text-slate-500">{formatMoney(v.effective_selling_price || pendingParent.selling_price)}</span>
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
        <Search aria-hidden className="pointer-events-none absolute top-1/2 left-3 h-4 w-4 -translate-y-1/2 text-slate-400" />
        <input type="text" aria-label={label} value={query} onChange={(e) => setQuery(e.target.value)} placeholder="Search by name or SKU..." className="h-10 w-full pr-3 pl-9" />
        {debounced.length >= 1 && (
          <div className="absolute z-30 mt-1.5 max-h-96 w-full overflow-y-auto rounded-xl border border-slate-200 bg-raised p-1 shadow-pop">
            {!data?.results.length ? (
              <p className="px-3 py-2.5 text-sm text-slate-500">{isFetching ? "Looking..." : `Nothing on sale matches “${debounced}”.`}</p>
            ) : (
              data.results.map((p) => (
                <button
                  key={p.id}
                  type="button"
                  onClick={() => (p.has_variants ? setPendingParent(p) : choose(p))}
                  className="flex w-full items-center justify-between gap-3 rounded-lg px-2 py-1.5 text-left hover:bg-slate-100"
                >
                  <PieceName name={p.name} options={p.has_variants ? "Sizes and colors" : undefined} sku={p.sku} image={p.primary_image?.image_url} />
                  <span className="shrink-0 text-sm font-medium text-slate-700">{formatMoney(p.selling_price)}</span>
                </button>
              ))
            )}
          </div>
        )}
      </div>
    </FieldWrapper>
  );
}
