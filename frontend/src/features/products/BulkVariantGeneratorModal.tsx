import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import {
  ArrowLeft,
  ArrowRight,
  Barcode,
  Check,
  CheckCircle2,
  Layers,
  Package,
  Plus,
  Search,
  Sparkles,
} from "lucide-react";
import { useEffect, useMemo, useState } from "react";

import { warehousesApi } from "@/api/services/org";
import { attributeOptionsApi, attributesApi, productsApi } from "@/api/services/products";
import { Alert } from "@/components/ui/Alert";
import { Badge } from "@/components/ui/Badge";
import { Button } from "@/components/ui/Button";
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
      push({ variant: "success", title: "Clothing Size & Color presets loaded" });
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
      push({ variant: "error", title: "Couldn't preview combinations", description: friendlyErrorMessage(err) }),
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
        title: `Created ${res.created_count} variant${res.created_count === 1 ? "" : "s"}`,
        description: res.skipped_count > 0 ? `${res.skipped_count} already existing skipped.` : undefined,
      });
      onClose();
    },
    onError: (err) =>
      push({ variant: "error", title: "Bulk variant creation failed", description: friendlyErrorMessage(err) }),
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
    push({ variant: "success", title: `Set opening stock to ${bulkStockInput} for ${selectedNewCount} variants` });
  };

  const toggleAllNew = (checked: boolean) => {
    setPreviewRows((prev) => prev.map((r) => (r.already_exists ? r : { ...r, selected: checked })));
  };

  return (
    <Modal
      open={open}
      onClose={onClose}
      title={`Generate Size & Color Variants — ${product.name}`}
      description="Pick the colors & sizes you carry, set default prices and stock, then review before saving."
      size="xl"
      footer={
        <div className="flex w-full flex-wrap items-center justify-between gap-3">
          <div className="flex items-center gap-2 text-xs text-slate-600">
            {step === 1 ? (
              estimatedCombinations > 0 ? (
                <span className="inline-flex items-center gap-1.5 font-medium text-brand-700">
                  <Sparkles className="h-3.5 w-3.5" />
                  {estimatedCombinations} variant combination{estimatedCombinations === 1 ? "" : "s"} ready to review
                </span>
              ) : (
                <span>Select at least one Color or Size to continue</span>
              )
            ) : (
              <Button variant="ghost" size="sm" onClick={() => setStep(1)}>
                <ArrowLeft className="h-4 w-4" /> Back to Selection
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
                Review {estimatedCombinations > 0 ? `${estimatedCombinations} ` : ""}Variant
                {estimatedCombinations === 1 ? "" : "s"} <ArrowRight className="h-4 w-4" />
              </Button>
            ) : (
              <Button
                disabled={selectedNewCount === 0 || createMutation.isPending}
                loading={createMutation.isPending}
                onClick={() => createMutation.mutate()}
              >
                <CheckCircle2 className="h-4 w-4" /> Create {selectedNewCount} Variant
                {selectedNewCount === 1 ? "" : "s"}
              </Button>
            )}
          </div>
        </div>
      }
    >
      <div className="flex flex-col gap-5">
        {/* Clean 2-Step Progress Bar */}
        <div className="flex items-center gap-3 rounded-xl border border-slate-200 bg-slate-50/70 px-4 py-2.5">
          <button
            type="button"
            onClick={() => setStep(1)}
            className={`flex items-center gap-2 text-xs font-semibold transition-colors ${
              step === 1 ? "text-brand-700" : "text-slate-600 hover:text-slate-900"
            }`}
          >
            <span
              className={`flex h-6 w-6 items-center justify-center rounded-full text-[11px] font-bold ${
                step === 1
                  ? "bg-brand-600 text-white"
                  : "bg-emerald-100 text-emerald-700"
              }`}
            >
              {step === 2 ? <Check className="h-3.5 w-3.5" /> : "1"}
            </span>
            Choose Colors, Sizes &amp; Defaults
          </button>
          <div className="h-px flex-1 bg-slate-200" />
          <div
            className={`flex items-center gap-2 text-xs font-semibold ${
              step === 2 ? "text-brand-700" : "text-slate-400"
            }`}
          >
            <span
              className={`flex h-6 w-6 items-center justify-center rounded-full text-[11px] font-bold ${
                step === 2 ? "bg-brand-600 text-white" : "bg-slate-200 text-slate-500"
              }`}
            >
              2
            </span>
            Review SKUs, Stock &amp; Create
          </div>
        </div>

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
                <div className="rounded-xl border border-dashed border-slate-300 bg-slate-50/50 p-8 text-center">
                  <Layers className="mx-auto mb-2.5 h-8 w-8 text-slate-400" />
                  <p className="text-sm font-semibold text-slate-900">No Size or Color options configured yet</p>
                  <p className="mx-auto mt-1 max-w-sm text-xs text-slate-500">
                    Load standard clothing Sizes (XS–3XL, Free Size, Waist 28–42) and 17 Colors in one click.
                  </p>
                  <Button
                    size="sm"
                    className="mt-4"
                    loading={seedPresetsMutation.isPending}
                    onClick={() => seedPresetsMutation.mutate()}
                  >
                    <Sparkles className="h-4 w-4" /> Seed Clothing Size &amp; Color Presets
                  </Button>
                </div>
              ) : (
                attributes.map((attr) => {
                  const chosen = selectedOptions[attr.id] ?? [];
                  const activeOpts = (attr.options ?? []).filter((o) => o.is_active);
                  const isSize = attr.code.toLowerCase() === "size";
                  const isColor = isColorAttribute(attr.code) || isColorAttribute(attr.name);

                  return (
                    <div key={attr.id} className="rounded-xl border border-slate-200 bg-white p-4 shadow-2xs">
                      <div className="mb-3 flex flex-wrap items-center justify-between gap-2">
                        <div className="flex items-center gap-2">
                          <h4 className="text-sm font-semibold text-slate-900">{attr.name}</h4>
                          <Badge status={chosen.length > 0 ? "info" : "neutral"}>
                            {chosen.length} selected
                          </Badge>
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

                      <div className="flex flex-wrap gap-1.5">
                        {activeOpts.map((opt) => {
                          const isChecked = chosen.includes(opt.id);
                          const swatch = isColor ? getColorSwatchStyle(opt.value) : null;
                          return (
                            <button
                              key={opt.id}
                              type="button"
                              onClick={() => toggleOption(attr.id, opt.id)}
                              className={`inline-flex items-center gap-1.5 rounded-lg border px-2.5 py-1.5 text-xs font-medium transition-all ${
                                isChecked
                                  ? "border-brand-600 bg-brand-50 text-brand-700 ring-1 ring-brand-600/20"
                                  : "border-slate-200 bg-white text-slate-700 hover:border-slate-300 hover:bg-slate-50"
                              }`}
                            >
                              {swatch && (
                                <span
                                  className={`h-3 w-3 shrink-0 rounded-full ${swatch.isLight ? "border border-slate-300" : ""}`}
                                  style={{ background: swatch.background }}
                                />
                              )}
                              <span>{opt.value}</span>
                              {isChecked && <Check className="h-3 w-3 text-brand-600" />}
                            </button>
                          );
                        })}
                      </div>

                      <div className="mt-3 flex items-center gap-2 border-t border-slate-100 pt-3">
                        <input
                          type="text"
                          placeholder={`Add custom ${attr.name.toLowerCase()} (e.g. ${isSize ? "44, Kids M" : "Mustard, Teal"})...`}
                          value={newOptionText[attr.id] ?? ""}
                          onChange={(e) => setNewOptionText((prev) => ({ ...prev, [attr.id]: e.target.value }))}
                          onKeyDown={(e) => {
                            if (e.key === "Enter" && (newOptionText[attr.id] ?? "").trim()) {
                              e.preventDefault();
                              addOptionMutation.mutate({ attributeId: attr.id, value: newOptionText[attr.id]! });
                            }
                          }}
                          className="h-8 flex-1 rounded-lg border border-slate-200 px-2.5 text-xs focus:border-brand-500 focus:outline-none focus:ring-2 focus:ring-brand-500/20"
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
                <div className="flex items-center justify-between px-1 text-xs text-slate-500">
                  <span>Missing standard sizes or colors?</span>
                  <button
                    type="button"
                    disabled={seedPresetsMutation.isPending}
                    onClick={() => seedPresetsMutation.mutate()}
                    className="inline-flex items-center gap-1 font-medium text-brand-600 hover:underline"
                  >
                    <Sparkles className="h-3.5 w-3.5" /> Reload Clothing Presets
                  </button>
                </div>
              )}
            </div>

            {/* RIGHT COLUMN: Live Summary & Defaults */}
            <div className="flex flex-col gap-4 lg:col-span-5">
              {/* Live Summary Banner */}
              <div className="rounded-xl border border-brand-200 bg-brand-50/60 p-4">
                <div className="flex items-center justify-between">
                  <span className="text-xs font-semibold uppercase tracking-wide text-brand-700">
                    Combinations Summary
                  </span>
                  <Badge status={estimatedCombinations > 0 ? "info" : "neutral"}>
                    {estimatedCombinations} variant{estimatedCombinations === 1 ? "" : "s"}
                  </Badge>
                </div>
                <p className="mt-1.5 text-xs text-slate-600">
                  {estimatedCombinations > 0 ? (
                    <>
                      Generating{" "}
                      <strong className="text-slate-900">{estimatedCombinations}</strong> unique SKU
                      {estimatedCombinations === 1 ? "" : "s"}
                      {Number(defaultOpeningStock) > 0 && (
                        <>
                          {" "}
                          with{" "}
                          <strong className="text-slate-900">
                            {estimatedCombinations * Number(defaultOpeningStock)} pcs
                          </strong>{" "}
                          total opening stock
                        </>
                      )}
                      .
                    </>
                  ) : (
                    "Pick sizes and colors on the left to see how many variants will be generated."
                  )}
                </p>
              </div>

              {/* Defaults Card */}
              <div className="rounded-xl border border-slate-200 bg-white p-4 shadow-2xs">
                <div className="mb-3 flex items-center justify-between">
                  <h4 className="text-sm font-semibold text-slate-900">Default Pricing &amp; Stock</h4>
                  {marginPercent !== null && (
                    <span className="rounded-full bg-emerald-50 px-2 py-0.5 text-[11px] font-semibold text-emerald-700">
                      {marginPercent}% margin
                    </span>
                  )}
                </div>

                <div className="flex flex-col gap-3">
                  <Input
                    label="SKU Prefix"
                    placeholder="e.g. DRESS-01"
                    value={skuPrefix}
                    onChange={(e) => setSkuPrefix(e.target.value)}
                  />
                  <div className="grid grid-cols-2 gap-3">
                    <Input
                      label="Cost Price (Rs)"
                      type="number"
                      min="0"
                      step="0.01"
                      placeholder="0"
                      value={defaultCostPrice}
                      onChange={(e) => setDefaultCostPrice(e.target.value)}
                    />
                    <Input
                      label="Selling Price (Rs)"
                      type="number"
                      min="0"
                      step="0.01"
                      placeholder="0"
                      value={defaultSellingPrice}
                      onChange={(e) => setDefaultSellingPrice(e.target.value)}
                    />
                  </div>
                  <Select
                    label="Warehouse (Opening Stock)"
                    value={warehouseId}
                    onChange={(e) => setWarehouseId(e.target.value)}
                    options={(warehousesQuery.data?.results ?? []).map((w) => ({ value: w.id, label: w.name }))}
                  />
                  <div className="grid grid-cols-2 gap-3">
                    <Input
                      label="Opening Stock / Variant"
                      type="number"
                      min="0"
                      step="1"
                      value={defaultOpeningStock}
                      onChange={(e) => setDefaultOpeningStock(e.target.value)}
                    />
                    <Input
                      label="Low-Stock Alert At"
                      type="number"
                      min="0"
                      step="1"
                      value={defaultReorderLevel}
                      onChange={(e) => setDefaultReorderLevel(e.target.value)}
                    />
                  </div>

                  <label className="mt-1 flex cursor-pointer items-start gap-2.5 rounded-lg border border-slate-200 bg-slate-50/70 p-2.5 text-xs text-slate-700">
                    <input
                      type="checkbox"
                      checked={autoBarcodes}
                      onChange={(e) => setAutoBarcodes(e.target.checked)}
                      className="mt-0.5 h-4 w-4 rounded border-slate-300 text-brand-600 focus:ring-brand-500"
                    />
                    <span>
                      <span className="flex items-center gap-1 font-semibold text-slate-900">
                        <Barcode className="h-3.5 w-3.5 text-brand-600" /> Auto-generate 13-digit barcodes
                      </span>
                      <span className="text-[11px] text-slate-500">
                        Ready for instant hangtag printing and POS barcode scanning.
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
            <div className="flex flex-wrap items-center justify-between gap-3 rounded-xl border border-slate-200 bg-slate-50/70 px-4 py-3">
              <div className="flex flex-wrap items-center gap-2">
                <Badge status="success">{selectedNewCount} new selected</Badge>
                {existingCount > 0 && <Badge status="neutral">{existingCount} already exist</Badge>}
                {totalOpeningStock > 0 && (
                  <span className="inline-flex items-center gap-1 rounded-full bg-white px-2.5 py-0.5 text-xs font-medium text-slate-700 ring-1 ring-slate-200">
                    <Package className="h-3.5 w-3.5 text-brand-600" /> {totalOpeningStock} pcs total stock
                  </span>
                )}
              </div>

              <div className="flex flex-wrap items-center gap-2">
                <div className="relative">
                  <Search className="pointer-events-none absolute left-2.5 top-1/2 h-3.5 w-3.5 -translate-y-1/2 text-slate-400" />
                  <input
                    type="text"
                    value={reviewSearch}
                    onChange={(e) => setReviewSearch(e.target.value)}
                    placeholder="Filter variants..."
                    className="h-8 w-40 rounded-lg border border-slate-200 bg-white pl-8 pr-2.5 text-xs focus:border-brand-500 focus:outline-none"
                  />
                </div>
                <div className="flex items-center gap-1 rounded-lg border border-slate-200 bg-white p-1">
                  <input
                    type="number"
                    min="0"
                    step="1"
                    placeholder="Stock for all"
                    value={bulkStockInput}
                    onChange={(e) => setBulkStockInput(e.target.value)}
                    className="h-6 w-24 px-2 text-xs focus:outline-none"
                  />
                  <Button size="sm" variant="outline" disabled={bulkStockInput === ""} onClick={applyBulkStock}>
                    Apply
                  </Button>
                </div>
              </div>
            </div>

            {/* Editable Table */}
            <div className="max-h-[46vh] overflow-auto rounded-xl border border-slate-200 bg-white">
              <table className="w-full text-left text-xs">
                <thead className="sticky top-0 z-10 border-b border-slate-200 bg-slate-50 text-[11px] font-semibold uppercase tracking-wide text-slate-500">
                  <tr>
                    <th className="px-3 py-2.5">
                      <input
                        type="checkbox"
                        checked={selectedNewCount > 0 && selectedNewCount === previewRows.length - existingCount}
                        onChange={(e) => toggleAllNew(e.target.checked)}
                        title="Select / deselect all new variants"
                      />
                    </th>
                    <th className="px-3 py-2.5">Color / Size</th>
                    <th className="px-3 py-2.5">SKU</th>
                    <th className="px-3 py-2.5">Barcode</th>
                    <th className="px-3 py-2.5">Cost (Rs)</th>
                    <th className="px-3 py-2.5">Selling (Rs)</th>
                    <th className="px-3 py-2.5">Opening Stock</th>
                    <th className="px-3 py-2.5">Reorder At</th>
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
                            <Badge status="neutral">Exists</Badge>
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
                            className="h-8 w-36 rounded-md border border-slate-200 px-2 font-mono text-xs focus:border-brand-500 focus:outline-none disabled:bg-slate-100"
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
                            placeholder={autoBarcodes ? "Auto" : "Optional"}
                            className="h-8 w-32 rounded-md border border-slate-200 px-2 font-mono text-xs focus:border-brand-500 focus:outline-none disabled:bg-slate-100"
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
                            className="h-8 w-24 rounded-md border border-slate-200 px-2 text-xs focus:border-brand-500 focus:outline-none disabled:bg-slate-100"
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
                            className="h-8 w-24 rounded-md border border-slate-200 px-2 text-xs focus:border-brand-500 focus:outline-none disabled:bg-slate-100"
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
                            className="h-8 w-20 rounded-md border border-slate-200 px-2 text-xs focus:border-brand-500 focus:outline-none disabled:bg-slate-100"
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
                            className="h-8 w-20 rounded-md border border-slate-200 px-2 text-xs focus:border-brand-500 focus:outline-none disabled:bg-slate-100"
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
      className="rounded-md border border-slate-200 bg-slate-50 px-2 py-0.5 text-[11px] font-medium text-slate-600 transition-colors hover:border-slate-300 hover:bg-slate-100 hover:text-slate-900"
    >
      {label}
    </button>
  );
}
