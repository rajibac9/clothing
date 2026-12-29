import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { ArrowLeft, ArrowRight, Plus, Search, Shirt } from "lucide-react";
import { useEffect, useMemo, useState } from "react";

import { warehousesApi } from "@/api/services/org";
import { attributeOptionsApi, attributesApi, productsApi } from "@/api/services/products";
import { Alert } from "@/components/ui/Alert";
import { Badge } from "@/components/ui/Badge";
import { Button } from "@/components/ui/Button";
import { EmptyState } from "@/components/ui/EmptyState";
import { Input, Select } from "@/components/ui/Field";
import { Modal } from "@/components/ui/Modal";
import { useToast } from "@/components/ui/ToastProvider";
import type { AttributeDefinition, BulkVariantPreviewItem, Product } from "@/types/products";
import { friendlyErrorMessage } from "@/utils/apiError";
import { getColorSwatchStyle, isColorAttribute } from "./colorSwatches";

interface BulkVariantGeneratorModalProps {
  open: boolean;
  onClose: () => void;
  product: Product;
}

interface EditablePreviewRow extends BulkVariantPreviewItem {
  selected: boolean;
  opening_stock: string;
  reorder_level: string;
}

/** Strips noisy database trailing zeros: "1000.0000" -> "1000", "1250.5000" -> "1250.50". */
function cleanDecimalString(value?: string | null): string {
  if (!value) return "";
  const num = Number(value);
  if (!Number.isFinite(num)) return value;
  return Number.isInteger(num) ? String(num) : num.toFixed(2).replace(/0$/, "");
}

export function BulkVariantGeneratorModal({ open, onClose, product }: BulkVariantGeneratorModalProps) {
  const { push } = useToast();
  const queryClient = useQueryClient();

  const [step, setStep] = useState<1 | 2>(1);
  const [selectedOptions, setSelectedOptions] = useState<Record<string, string[]>>({});
  const [skuPrefix, setSkuPrefix] = useState(product.sku);
  const [defaultCostPrice, setDefaultCostPrice] = useState(cleanDecimalString(product.cost_price));
  const [defaultSellingPrice, setDefaultSellingPrice] = useState(cleanDecimalString(product.selling_price));
  const [defaultOpeningStock, setDefaultOpeningStock] = useState("0");
  const [defaultReorderLevel, setDefaultReorderLevel] = useState("5");
  const [warehouseId, setWarehouseId] = useState("");
  const [autoBarcodes, setAutoBarcodes] = useState(true);

  const [newOptionText, setNewOptionText] = useState<Record<string, string>>({});
  const [previewRows, setPreviewRows] = useState<EditablePreviewRow[]>([]);
  const [reviewSearch, setReviewSearch] = useState("");
  const [bulkStockInput, setBulkStockInput] = useState("");

  const attributesQuery = useQuery({
    queryKey: ["variant-attributes"],
    queryFn: () => attributesApi.list({ is_variant_attribute: "true", is_active: "true", page_size: 100 }),
    enabled: open,
  });

  const warehousesQuery = useQuery({
    queryKey: ["warehouses", "options"],
    queryFn: () => warehousesApi.list({ page_size: 100 }),
    enabled: open,
  });

  useEffect(() => {
    if (open) {
      setStep(1);
      setSkuPrefix(product.sku);
      setDefaultCostPrice(cleanDecimalString(product.cost_price));
      setDefaultSellingPrice(cleanDecimalString(product.selling_price));
      setDefaultOpeningStock("0");
      setDefaultReorderLevel("5");
      setPreviewRows([]);
      setReviewSearch("");
      setBulkStockInput("");
    }
  }, [open, product]);

  useEffect(() => {
    const whList = warehousesQuery.data?.results ?? [];
    if (!warehouseId && whList.length > 0) {
      setWarehouseId(whList[0]!.id);
    }
  }, [warehousesQuery.data, warehouseId]);

  const seedPresetsMutation = useMutation({
    mutationFn: () => attributesApi.seedRetailPresets(),
    onSuccess: () => {
      void queryClient.invalidateQueries({ queryKey: ["variant-attributes"] });
      push({ variant: "success", title: "The usual ones are back" });
    },
    onError: (err) =>
      push({ variant: "error", title: "Couldn't load presets", description: friendlyErrorMessage(err) }),
  });

  const addOptionMutation = useMutation({
    mutationFn: ({ attributeId, value }: { attributeId: string; value: string }) =>
      attributeOptionsApi.create({ attribute_id: attributeId, value: value.trim() }),
    onSuccess: (createdOpt, vars) => {
      void queryClient.invalidateQueries({ queryKey: ["variant-attributes"] });
      setNewOptionText((prev) => ({ ...prev, [vars.attributeId]: "" }));
      setSelectedOptions((prev) => {
        const current = prev[vars.attributeId] ?? [];
        return { ...prev, [vars.attributeId]: [...current, createdOpt.id] };
      });
      push({ variant: "success", title: `Added "${createdOpt.value}"` });
    },
    onError: (err) =>
      push({ variant: "error", title: "Couldn't add option", description: friendlyErrorMessage(err) }),
  });

  const toggleOption = (attributeId: string, optionId: string) => {
    setSelectedOptions((prev) => {
      const current = prev[attributeId] ?? [];
      const next = current.includes(optionId)
        ? current.filter((id) => id !== optionId)
        : [...current, optionId];
      return { ...prev, [attributeId]: next };
    });
  };

  const selectQuickGroup = (attr: AttributeDefinition, codes: string[]) => {
    const matchingIds = (attr.options ?? [])
      .filter((o) => o.is_active && codes.includes(o.code.toLowerCase()))
      .map((o) => o.id);
    setSelectedOptions((prev) => ({ ...prev, [attr.id]: matchingIds }));
  };

  const activeSelections = Object.entries(selectedOptions)
    .filter(([, optIds]) => optIds.length > 0)
    .map(([attribute_id, option_ids]) => ({ attribute_id, option_ids }));

  const estimatedCombinations = useMemo(() => {
    if (activeSelections.length === 0) return 0;
    return activeSelections.reduce((acc, sel) => acc * sel.option_ids.length, 1);
  }, [activeSelections]);

  const marginPercent = useMemo(() => {
    const c = Number(defaultCostPrice);
    const s = Number(defaultSellingPrice);
    if (!Number.isFinite(c) || !Number.isFinite(s) || c <= 0 || s <= 0) return null;
    return Math.round(((s - c) / s) * 100);
  }, [defaultCostPrice, defaultSellingPrice]);

  const previewMutation = useMutation({
    mutationFn: () =>
      productsApi.bulkPreviewVariants(product.id, {
        attribute_selections: activeSelections,
        sku_prefix: skuPrefix.trim() || product.sku,
        default_cost_price: defaultCostPrice || null,
        default_selling_price: defaultSellingPrice || null,
        auto_generate_barcodes: autoBarcodes,
      }),
    onSuccess: (res) => {
      setPreviewRows(
        res.items.map((item) => ({
          ...item,
          cost_price: cleanDecimalString(item.cost_price),
          selling_price: cleanDecimalString(item.selling_price),
          selected: !item.already_exists,
          opening_stock: defaultOpeningStock || "0",
          reorder_level: defaultReorderLevel || "0",
        })),
      );
      setStep(2);
    },
    onError: (err) =>
      push({ variant: "error", title: "That did not work", description: friendlyErrorMessage(err) }),
  });

  const createMutation = useMutation({
    mutationFn: () => {
      const toCreate = previewRows.filter((r) => r.selected && !r.already_exists);
      return productsApi.bulkCreateVariants(product.id, {
        warehouse_id: warehouseId || null,
        auto_generate_barcodes: autoBarcodes,
        skip_existing: true,
        items: toCreate.map((r) => ({
          sku: r.sku,
          barcode: r.barcode,
          cost_price: r.cost_price || null,
          selling_price: r.selling_price || null,
          status: "active",
          opening_stock: r.opening_stock && Number(r.opening_stock) > 0 ? r.opening_stock : null,
          reorder_level: r.reorder_level && Number(r.reorder_level) >= 0 ? r.reorder_level : null,
          attributes: r.attributes.map((a) => ({
            attribute_code: a.attribute_code,
            option_code: a.option_code,
          })),
        })),
      });
    },
    onSuccess: (res) => {
      void queryClient.invalidateQueries({ queryKey: ["product-matrix", product.id] });
      void queryClient.invalidateQueries({ queryKey: ["products", product.id] });
      void queryClient.invalidateQueries({ queryKey: ["products"] });
      void queryClient.invalidateQueries({ queryKey: ["inventory-balances"] });
      push({
        variant: "success",
        title: `${res.created_count} added`,
        description: res.skipped_count > 0 ? `${res.skipped_count} already existing skipped.` : undefined,
      });
      onClose();
    },
    onError: (err) =>
      push({ variant: "error", title: "They were not added", description: friendlyErrorMessage(err) }),
  });

  const attributes = attributesQuery.data?.results ?? [];
  const selectedNewRows = previewRows.filter((r) => r.selected && !r.already_exists);
  const selectedNewCount = selectedNewRows.length;
  const existingCount = previewRows.filter((r) => r.already_exists).length;
  const totalOpeningStock = selectedNewRows.reduce((sum, r) => sum + (Number(r.opening_stock) || 0), 0);

  const filteredPreviewRows = useMemo(() => {
    const q = reviewSearch.trim().toLowerCase();
    if (!q) return previewRows.map((row, idx) => ({ row, idx }));
    return previewRows
      .map((row, idx) => ({ row, idx }))
      .filter(
        ({ row }) =>
          row.label.toLowerCase().includes(q) ||
          row.sku.toLowerCase().includes(q) ||
          row.barcode.toLowerCase().includes(q),
      );
  }, [previewRows, reviewSearch]);

  const applyBulkStock = () => {
    if (bulkStockInput === "") return;
    setPreviewRows((prev) =>
      prev.map((row) => (row.already_exists || !row.selected ? row : { ...row, opening_stock: bulkStockInput })),
    );
    push({ variant: "success", title: `${bulkStockInput} of each` });
  };

  const toggleAllNew = (checked: boolean) => {
    setPreviewRows((prev) => prev.map((r) => (r.already_exists ? r : { ...r, selected: checked })));
  };

  return (
    <Modal
      open={open}
      onClose={onClose}
      title={step === 1 ? "Which sizes and colors?" : "Is this right?"}
      description={step === 1 ? `Press everything ${product.name} comes in.` : "Change a price or a number where one is different."}
      size="xl"
      footer={
        <div className="flex w-full flex-wrap items-center justify-between gap-3">
          <div className="flex items-center gap-2 text-xs text-slate-600">
            {step === 1 ? (
              estimatedCombinations > 0 ? (
                <span>
                  <strong className="text-slate-900">{estimatedCombinations}</strong> to make
                </span>
              ) : (
                <span>Choose at least one</span>
              )
            ) : (
              <Button variant="ghost" size="sm" onClick={() => setStep(1)}>
                <ArrowLeft className="h-4 w-4" /> Back
              </Button>
            )}
          </div>

          <div className="flex items-center gap-2">
            <Button variant="outline" onClick={onClose}>
              Cancel
            </Button>
            {step === 1 ? (
              <Button
                disabled={estimatedCombinations === 0 || previewMutation.isPending}
                loading={previewMutation.isPending}
                onClick={() => previewMutation.mutate()}
              >
                Next <ArrowRight className="h-4 w-4" />
              </Button>
            ) : (
              <Button
                disabled={selectedNewCount === 0 || createMutation.isPending}
                loading={createMutation.isPending}
                onClick={() => createMutation.mutate()}
              >
                {selectedNewCount === 1 ? "Add 1 size" : `Add ${selectedNewCount} sizes`}
              </Button>
            )}
          </div>
        </div>
      }
    >
      <div className="flex flex-col gap-5">
        {(previewMutation.isError || createMutation.isError) && (
          <Alert variant="danger">
            {friendlyErrorMessage(previewMutation.error || createMutation.error)}
          </Alert>
        )}

        {step === 1 ? (
          <div className="grid grid-cols-1 gap-5 lg:grid-cols-12">
            {/* LEFT COLUMN: Color & Size Pickers */}
            <div className="flex flex-col gap-4 lg:col-span-7">
              {attributes.length === 0 ? (
                <EmptyState
                  icon={Shirt}
                  title="No sizes or colors yet"
                  description="Start with the usual ones: XS to 3XL, waist 28 to 42, free size, and 17 colors."
                  action={
                    <Button loading={seedPresetsMutation.isPending} onClick={() => seedPresetsMutation.mutate()}>
                      Add the usual ones
                    </Button>
                  }
                />
              ) : (
                attributes.map((attr) => {
                  const chosen = selectedOptions[attr.id] ?? [];
                  const activeOpts = (attr.options ?? []).filter((o) => o.is_active);
                  const isSize = attr.code.toLowerCase() === "size";
                  const isColor = isColorAttribute(attr.code) || isColorAttribute(attr.name);

                  return (
                    <div key={attr.id} className="border-b border-slate-200 pb-5 last:border-0">
                      <div className="mb-3 flex flex-wrap items-center justify-between gap-2">
                        <div className="flex items-center gap-2">
                          <h3 className="text-base font-semibold text-slate-900">{attr.name}</h3>
                          {chosen.length > 0 && <span className="text-[13px] text-slate-500">{chosen.length} chosen</span>}
                        </div>
                        <div className="flex flex-wrap items-center gap-1">
                          {isColor && (
                            <>
                              <QuickChip
                                label="Essentials"
                                onClick={() => selectQuickGroup(attr, ["black", "white", "navy", "grey", "beige"])}
                              />
                              <QuickChip
                                label="Festive"
                                onClick={() => selectQuickGroup(attr, ["red", "maroon", "pink", "purple", "cream"])}
                              />
                            </>
                          )}
                          {isSize && (
                            <>
                              <QuickChip label="XS–XL" onClick={() => selectQuickGroup(attr, ["xs", "s", "m", "l", "xl"])} />
                              <QuickChip label="S–XXL" onClick={() => selectQuickGroup(attr, ["s", "m", "l", "xl", "xxl"])} />
                              <QuickChip
                                label="Waist 28–38"
                                onClick={() => selectQuickGroup(attr, ["28", "30", "32", "34", "36", "38"])}
                              />
                            </>
                          )}
                          <QuickChip
                            label="All"
                            onClick={() =>
                              setSelectedOptions((prev) => ({
                                ...prev,
                                [attr.id]: activeOpts.map((o) => o.id),
                              }))
                            }
                          />
                          <QuickChip
                            label="Clear"
                            onClick={() => setSelectedOptions((prev) => ({ ...prev, [attr.id]: [] }))}
                          />
                        </div>
                      </div>

                      <div className="flex flex-wrap gap-2">
                        {activeOpts.map((opt) => {
                          const isChecked = chosen.includes(opt.id);
                          const swatch = isColor ? getColorSwatchStyle(opt.value) : null;
                          return (
                            <button
                              key={opt.id}
                              type="button"
                              aria-pressed={isChecked}
                              onClick={() => toggleOption(attr.id, opt.id)}
                              className={`inline-flex h-10 min-w-11 items-center justify-center gap-2 rounded-lg border px-3 text-sm font-medium transition-colors ${
                                isChecked
                                  ? "border-brand-600 bg-brand-50 text-brand-700 ring-1 ring-brand-600"
                                  : "border-slate-300 text-slate-700 hover:bg-slate-100"
                              }`}
                            >
                              {swatch && (
                                <span
                                  className={`h-3 w-3 shrink-0 rounded-full ${swatch.isLight ? "border border-slate-300" : ""}`}
                                  style={{ background: swatch.background }}
                                />
                              )}
                              <span>{opt.value}</span>
                            </button>
                          );
                        })}
                      </div>

                      <div className="mt-3 flex items-center gap-2">
                        <input
                          type="text"
                          placeholder={`Another one: ${isSize ? "44, Kids M" : "Mustard, Teal"}`}
                          value={newOptionText[attr.id] ?? ""}
                          onChange={(e) => setNewOptionText((prev) => ({ ...prev, [attr.id]: e.target.value }))}
                          onKeyDown={(e) => {
                            if (e.key === "Enter" && (newOptionText[attr.id] ?? "").trim()) {
                              e.preventDefault();
                              addOptionMutation.mutate({ attributeId: attr.id, value: newOptionText[attr.id]! });
                            }
                          }}
                          className="h-8 min-w-0 flex-1 px-2.5 text-sm"
                        />
                        <Button
                          size="sm"
                          variant="outline"
                          disabled={!(newOptionText[attr.id] ?? "").trim() || addOptionMutation.isPending}
                          onClick={() =>
                            addOptionMutation.mutate({ attributeId: attr.id, value: newOptionText[attr.id]! })
                          }
                        >
                          <Plus className="h-3.5 w-3.5" /> Add
                        </Button>
                      </div>
                    </div>
                  );
                })
              )}

              {attributes.length > 0 && (
                <div className="flex items-center justify-between text-[13px] text-slate-500">
                  <span>Some usual ones missing?</span>
                  <button
                    type="button"
                    disabled={seedPresetsMutation.isPending}
                    onClick={() => seedPresetsMutation.mutate()}
                    className="inline-flex items-center gap-1 font-medium text-brand-600 hover:underline"
                  >
                    Bring them back
                  </button>
                </div>
              )}
            </div>

            {/* RIGHT COLUMN: Live Summary & Defaults */}
            <div className="flex flex-col gap-4 lg:col-span-5">
              {/* Defaults Card */}
              <div className="rounded-xl border border-slate-200 bg-slate-50 p-4">
                <div className="mb-3 flex items-center justify-between">
                  <h3 className="text-base font-semibold text-slate-900">For each of them</h3>
                  {marginPercent !== null && <span className="text-[13px] text-slate-500">You keep {marginPercent}%</span>}
                </div>

                <div className="flex flex-col gap-3">
                  <Input
                    label="SKU starts with"
                    value={skuPrefix}
                    onChange={(e) => setSkuPrefix(e.target.value)}
                  />
                  <div className="grid grid-cols-2 gap-3">
                    <Input
                      label="What you paid"
                      type="number"
                      min="0"
                      step="0.01"
                      placeholder="0"
                      value={defaultCostPrice}
                      onChange={(e) => setDefaultCostPrice(e.target.value)}
                    />
                    <Input
                      label="Selling price"
                      type="number"
                      min="0"
                      step="0.01"
                      placeholder="0"
                      value={defaultSellingPrice}
                      onChange={(e) => setDefaultSellingPrice(e.target.value)}
                    />
                  </div>
                  <Select
                    label="Where they are"
                    value={warehouseId}
                    onChange={(e) => setWarehouseId(e.target.value)}
                    options={(warehousesQuery.data?.results ?? []).map((w) => ({ value: w.id, label: w.name }))}
                  />
                  <div className="grid grid-cols-2 gap-3">
                    <Input
                      label="How many you have"
                      type="number"
                      min="0"
                      step="1"
                      value={defaultOpeningStock}
                      onChange={(e) => setDefaultOpeningStock(e.target.value)}
                    />
                    <Input
                      label="Warn me at"
                      type="number"
                      min="0"
                      step="1"
                      value={defaultReorderLevel}
                      onChange={(e) => setDefaultReorderLevel(e.target.value)}
                    />
                  </div>

                  <label className="mt-1 flex cursor-pointer items-start gap-2.5 text-sm text-slate-700">
                    <input
                      type="checkbox"
                      checked={autoBarcodes}
                      onChange={(e) => setAutoBarcodes(e.target.checked)}
                      className="mt-0.5 h-4 w-4 rounded border-slate-300 text-brand-600 focus:ring-brand-500"
                    />
                    <span>
                      <span className="flex items-center gap-1 font-semibold text-slate-900">
                        Give each one a barcode
                      </span>
                      <span className="text-[13px] text-slate-500">
                        So you can print tags and scan them at the counter.
                      </span>
                    </span>
                  </label>
                </div>
              </div>
            </div>
          </div>
        ) : (
          /* STEP 2: Full-width Review & Customize Matrix */
          <div className="flex flex-col gap-3">
            {/* Summary & Bulk Tools Bar */}
            <div className="flex flex-wrap items-center justify-between gap-3">
              <div className="flex flex-wrap items-center gap-2">
                <span className="text-sm font-medium text-slate-900">{selectedNewCount} new</span>
                {existingCount > 0 && <span className="text-sm text-slate-500">{existingCount} you already have</span>}
                {totalOpeningStock > 0 && <span className="text-sm text-slate-500">{totalOpeningStock} pieces in all</span>}
              </div>

              <div className="flex flex-wrap items-center gap-2">
                <div className="relative">
                  <Search className="pointer-events-none absolute left-2.5 top-1/2 h-3.5 w-3.5 -translate-y-1/2 text-slate-400" />
                  <input
                    type="text"
                    value={reviewSearch}
                    onChange={(e) => setReviewSearch(e.target.value)}
                    placeholder="Find one"
                    className="h-8 w-40 rounded-lg border border-slate-200 bg-surface pl-8 pr-2.5 text-xs"
                  />
                </div>
                <div className="flex items-center gap-1 rounded-lg border border-slate-200 bg-surface p-1">
                  <input
                    type="number"
                    min="0"
                    step="1"
                    placeholder="How many of each"
                    value={bulkStockInput}
                    onChange={(e) => setBulkStockInput(e.target.value)}
                    className="bare h-6 w-32 bg-transparent px-2 text-xs outline-none"
                  />
                  <Button size="sm" variant="outline" disabled={bulkStockInput === ""} onClick={applyBulkStock}>
                    Fill in
                  </Button>
                </div>
              </div>
            </div>

            {/* Editable Table */}
            <div className="max-h-[46vh] overflow-auto rounded-xl border border-slate-200 bg-surface">
              <table className="w-full text-left text-xs">
                <thead className="sticky top-0 z-10 border-b border-slate-200 bg-slate-50 text-[13px] text-slate-500 [&_th]:font-medium">
                  <tr>
                    <th className="px-3 py-2.5">
                      <input
                        type="checkbox"
                        checked={selectedNewCount > 0 && selectedNewCount === previewRows.length - existingCount}
                        onChange={(e) => toggleAllNew(e.target.checked)}
                        aria-label="Choose all"
                      />
                    </th>
                    <th className="px-3 py-2.5">Size and color</th>
                    <th className="px-3 py-2.5">SKU</th>
                    <th className="px-3 py-2.5">Barcode</th>
                    <th className="px-3 py-2.5">You paid</th>
                    <th className="px-3 py-2.5">Price</th>
                    <th className="px-3 py-2.5">How many</th>
                    <th className="px-3 py-2.5">Warn at</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-100">
                  {filteredPreviewRows.map(({ row, idx }) => {
                    const colorAttr = row.attributes.find(
                      (a) => isColorAttribute(a.attribute_code) || isColorAttribute(a.attribute_name),
                    );
                    const swatch = colorAttr ? getColorSwatchStyle(colorAttr.option_value) : null;

                    return (
                      <tr
                        key={row.combination_signature}
                        className={row.already_exists ? "bg-slate-50/80 text-slate-400" : "hover:bg-slate-50/60"}
                      >
                        <td className="px-3 py-2">
                          {row.already_exists ? (
                            <Badge status="neutral">Have it</Badge>
                          ) : (
                            <input
                              type="checkbox"
                              checked={row.selected}
                              onChange={(e) =>
                                setPreviewRows((prev) =>
                                  prev.map((r, i) => (i === idx ? { ...r, selected: e.target.checked } : r)),
                                )
                              }
                            />
                          )}
                        </td>
                        <td className="px-3 py-2">
                          <div className="flex items-center gap-2 font-medium text-slate-900">
                            {swatch && (
                              <span
                                className={`h-3.5 w-3.5 shrink-0 rounded-full ${swatch.isLight ? "border border-slate-300" : ""}`}
                                style={{ background: swatch.background }}
                              />
                            )}
                            <span>{row.label}</span>
                          </div>
                        </td>
                        <td className="px-3 py-2">
                          <input
                            type="text"
                            disabled={row.already_exists}
                            value={row.sku}
                            onChange={(e) =>
                              setPreviewRows((prev) =>
                                prev.map((r, i) => (i === idx ? { ...r, sku: e.target.value } : r)),
                              )
                            }
                            className="h-8 w-36 px-2 font-mono text-xs"
                          />
                        </td>
                        <td className="px-3 py-2">
                          <input
                            type="text"
                            disabled={row.already_exists}
                            value={row.barcode}
                            onChange={(e) =>
                              setPreviewRows((prev) =>
                                prev.map((r, i) => (i === idx ? { ...r, barcode: e.target.value } : r)),
                              )
                            }
                            placeholder={autoBarcodes ? "Made for you" : ""}
                            className="h-8 w-32 px-2 font-mono text-xs"
                          />
                        </td>
                        <td className="px-3 py-2">
                          <input
                            type="number"
                            step="0.01"
                            disabled={row.already_exists}
                            value={row.cost_price}
                            onChange={(e) =>
                              setPreviewRows((prev) =>
                                prev.map((r, i) => (i === idx ? { ...r, cost_price: e.target.value } : r)),
                              )
                            }
                            className="h-8 w-24 px-2 text-xs"
                          />
                        </td>
                        <td className="px-3 py-2">
                          <input
                            type="number"
                            step="0.01"
                            disabled={row.already_exists}
                            value={row.selling_price}
                            onChange={(e) =>
                              setPreviewRows((prev) =>
                                prev.map((r, i) => (i === idx ? { ...r, selling_price: e.target.value } : r)),
                              )
                            }
                            className="h-8 w-24 px-2 text-xs"
                          />
                        </td>
                        <td className="px-3 py-2">
                          <input
                            type="number"
                            min="0"
                            step="1"
                            disabled={row.already_exists}
                            value={row.opening_stock}
                            onChange={(e) =>
                              setPreviewRows((prev) =>
                                prev.map((r, i) => (i === idx ? { ...r, opening_stock: e.target.value } : r)),
                              )
                            }
                            className="h-8 w-20 px-2 text-xs"
                          />
                        </td>
                        <td className="px-3 py-2">
                          <input
                            type="number"
                            min="0"
                            step="1"
                            disabled={row.already_exists}
                            value={row.reorder_level}
                            onChange={(e) =>
                              setPreviewRows((prev) =>
                                prev.map((r, i) => (i === idx ? { ...r, reorder_level: e.target.value } : r)),
                              )
                            }
                            className="h-8 w-20 px-2 text-xs"
                          />
                        </td>
                      </tr>
                    );
                  })}
                </tbody>
              </table>
            </div>
          </div>
        )}
      </div>
    </Modal>
  );
}

function QuickChip({ label, onClick }: { label: string; onClick: () => void }) {
  return (
    <button
      type="button"
      onClick={onClick}
      className="h-7 rounded-md px-2 text-[13px] font-medium text-brand-600 hover:bg-brand-50"
    >
      {label}
    </button>
  );
}
