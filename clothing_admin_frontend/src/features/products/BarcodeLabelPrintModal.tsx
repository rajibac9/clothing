import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { Barcode, Download, Minus, Plus, Printer, RefreshCw, Sparkles } from "lucide-react";
import { useEffect, useMemo, useState } from "react";

import { variantsApi } from "@/api/services/products";
import { Alert } from "@/components/ui/Alert";
import { Badge } from "@/components/ui/Badge";
import { Button } from "@/components/ui/Button";
import { Modal } from "@/components/ui/Modal";
import { Select } from "@/components/ui/Field";
import { useToast } from "@/components/ui/ToastProvider";
import type { BarcodeLabelPreviewItem } from "@/types/products";
import { friendlyErrorMessage } from "@/utils/apiError";

export interface PrintableLabelTarget {
  variant_id?: string | null;
  product_id: string;
  label: string;
  sku: string;
  barcode?: string;
  selling_price?: string;
  on_hand_quantity?: number;
  default_quantity?: number;
}

interface BarcodeLabelPrintModalProps {
  open: boolean;
  onClose: () => void;
  productId?: string;
  targets: PrintableLabelTarget[];
}

type LabelTemplateId = "thermal_50x25" | "thermal_38x25" | "a4_24" | "a4_40";

const TEMPLATE_OPTIONS: { value: LabelTemplateId; label: string }[] = [
  { value: "thermal_50x25", label: "Thermal Roll — 50 × 25 mm (1-up)" },
  { value: "thermal_38x25", label: "Thermal Roll — 38 × 25 mm (1-up)" },
  { value: "a4_24", label: "A4 Sticker Sheet — 24 Labels (3 × 8)" },
  { value: "a4_40", label: "A4 Sticker Sheet — 40 Labels (4 × 10)" },
];

/**
 * Deterministic visual bar pattern for live browser preview (the actual PDF
 * uses ReportLab's crisp vector Code128 implementation).
 */
function renderBarcodeBarsSvg(code: string) {
  const text = code || "000000000000";
  const bars: { x: number; w: number }[] = [];
  let cursor = 4;
  // Start guard
  bars.push({ x: cursor, w: 2 });
  cursor += 3;
  bars.push({ x: cursor, w: 1 });
  cursor += 3;

  for (let i = 0; i < text.length; i++) {
    const ch = text.charCodeAt(i);
    const w1 = (ch % 3) + 1;
    const g1 = ((ch >> 2) % 2) + 1;
    const w2 = ((ch >> 3) % 2) + 1;
    const g2 = ((ch >> 4) % 2) + 1;
    bars.push({ x: cursor, w: w1 });
    cursor += w1 + g1;
    bars.push({ x: cursor, w: w2 });
    cursor += w2 + g2;
  }

  // Stop guard
  bars.push({ x: cursor, w: 2 });
  cursor += 3;
  bars.push({ x: cursor, w: 1 });
  cursor += 4;

  return (
    <svg viewBox={`0 0 ${cursor} 36`} className="h-10 w-full max-w-[180px]" preserveAspectRatio="none">
      {bars.map((b, idx) => (
        <rect key={idx} x={b.x} y={2} width={b.w} height={32} fill="#0f172a" />
      ))}
    </svg>
  );
}

export function BarcodeLabelPrintModal({ open, onClose, productId, targets }: BarcodeLabelPrintModalProps) {
  const { push } = useToast();
  const queryClient = useQueryClient();

  const [template, setTemplate] = useState<LabelTemplateId>("thermal_50x25");
  const [includeStoreName, setIncludeStoreName] = useState(true);
  const [includePrice, setIncludePrice] = useState(true);
  const [includeSku, setIncludeSku] = useState(true);
  const [includeAttributes, setIncludeAttributes] = useState(true);
  const [quantities, setQuantities] = useState<Record<string, number>>({});

  useEffect(() => {
    if (!open) return;
    const initial: Record<string, number> = {};
    for (const t of targets) {
      const key = t.variant_id || t.product_id;
      initial[key] = t.default_quantity ?? 1;
    }
    setQuantities(initial);
  }, [open, targets]);

  const activeItemsPayload = useMemo(() => {
    return targets
      .map((t) => {
        const key = t.variant_id || t.product_id;
        const qty = quantities[key] ?? 0;
        return {
          variant_id: t.variant_id ?? null,
          product_id: t.product_id,
          quantity: qty,
        };
      })
      .filter((item) => item.quantity > 0);
  }, [targets, quantities]);

  const totalLabels = useMemo(
    () => activeItemsPayload.reduce((acc, item) => acc + item.quantity, 0),
    [activeItemsPayload],
  );

  const previewQuery = useQuery({
    queryKey: ["barcode-labels-preview", activeItemsPayload, template],
    queryFn: async () => {
      if (activeItemsPayload.length === 0) return { template, total_labels: 0, items: [] as BarcodeLabelPreviewItem[] };
      const res = await variantsApi.previewBarcodeLabels({
        items: activeItemsPayload,
        template,
        include_store_name: includeStoreName,
        include_price: includePrice,
        include_sku: includeSku,
        include_attributes: includeAttributes,
        auto_assign_missing: true,
      });
      if (productId) {
        void queryClient.invalidateQueries({ queryKey: ["product-matrix", productId] });
        void queryClient.invalidateQueries({ queryKey: ["products", productId] });
      }
      return res;
    },
    enabled: open && activeItemsPayload.length > 0,
  });

  const downloadMutation = useMutation({
    mutationFn: async (mode: "print" | "download") => {
      const blob = await variantsApi.downloadBarcodeLabelsPdf({
        items: activeItemsPayload,
        template,
        include_store_name: includeStoreName,
        include_price: includePrice,
        include_sku: includeSku,
        include_attributes: includeAttributes,
        auto_assign_missing: true,
      });
      const url = URL.createObjectURL(blob);
      if (mode === "print") {
        const win = window.open(url, "_blank");
        if (!win) {
          const a = document.createElement("a");
          a.href = url;
          a.download = `barcode-labels-${template}.pdf`;
          a.click();
        }
      } else {
        const a = document.createElement("a");
        a.href = url;
        a.download = `barcode-labels-${template}.pdf`;
        document.body.appendChild(a);
        a.click();
        document.body.removeChild(a);
      }
      setTimeout(() => URL.revokeObjectURL(url), 30000);
    },
    onSuccess: (_, mode) => {
      push({
        variant: "success",
        title: mode === "print" ? "Barcode PDF opened for printing" : "Barcode PDF downloaded",
      });
    },
    onError: (err) => {
      push({
        variant: "error",
        title: "Couldn't generate barcode labels",
        description: friendlyErrorMessage(err),
      });
    },
  });

  const setAllQuantities = (qty: number) => {
    const next: Record<string, number> = {};
    for (const t of targets) {
      next[t.variant_id || t.product_id] = qty;
    }
    setQuantities(next);
  };

  const matchStockQuantities = () => {
    const next: Record<string, number> = {};
    for (const t of targets) {
      const key = t.variant_id || t.product_id;
      const stock = Math.max(0, Math.round(Number(t.on_hand_quantity ?? 1)));
      next[key] = stock > 0 ? Math.min(stock, 500) : 1;
    }
    setQuantities(next);
  };

  const samplePreviewItem = previewQuery.data?.items?.[0];

  return (
    <Modal
      open={open}
      onClose={onClose}
      title="Print Barcode Labels"
      description="Generate Code128 retail barcode tags for thermal label rolls or A4 sticker sheets."
      size="lg"
      footer={
        <>
          <Button variant="outline" onClick={onClose}>
            Close
          </Button>
          <Button
            variant="outline"
            disabled={totalLabels === 0 || downloadMutation.isPending}
            loading={downloadMutation.isPending}
            onClick={() => downloadMutation.mutate("download")}
          >
            <Download className="h-4 w-4" /> Download PDF ({totalLabels})
          </Button>
          <Button
            disabled={totalLabels === 0 || downloadMutation.isPending}
            loading={downloadMutation.isPending}
            onClick={() => downloadMutation.mutate("print")}
          >
            <Printer className="h-4 w-4" /> Print Labels ({totalLabels})
          </Button>
        </>
      }
    >
      <div className="flex flex-col gap-5">
        {previewQuery.isError && <Alert variant="danger">{friendlyErrorMessage(previewQuery.error)}</Alert>}

        <div className="grid grid-cols-1 gap-4 lg:grid-cols-12">
          {/* Left column: Settings */}
          <div className="flex flex-col gap-3 lg:col-span-7">
            <Select
              label="Label Paper / Printer Format"
              value={template}
              onChange={(e) => setTemplate(e.target.value as LabelTemplateId)}
              options={TEMPLATE_OPTIONS}
            />

            <div className="rounded-lg border border-slate-200 bg-slate-50 p-3">
              <p className="mb-2 text-xs font-semibold uppercase tracking-wide text-slate-500">
                Printed Label Fields
              </p>
              <div className="grid grid-cols-2 gap-2 text-sm text-slate-700">
                <label className="flex items-center gap-2">
                  <input
                    type="checkbox"
                    checked={includeStoreName}
                    onChange={(e) => setIncludeStoreName(e.target.checked)}
                  />
                  Store Name
                </label>
                <label className="flex items-center gap-2">
                  <input
                    type="checkbox"
                    checked={includeAttributes}
                    onChange={(e) => setIncludeAttributes(e.target.checked)}
                  />
                  Size / Color
                </label>
                <label className="flex items-center gap-2">
                  <input type="checkbox" checked={includeSku} onChange={(e) => setIncludeSku(e.target.checked)} />
                  SKU Code
                </label>
                <label className="flex items-center gap-2">
                  <input type="checkbox" checked={includePrice} onChange={(e) => setIncludePrice(e.target.checked)} />
                  Selling Price
                </label>
              </div>
            </div>
          </div>

          {/* Right column: Live Tag Preview */}
          <div className="flex flex-col items-center justify-center rounded-lg border border-dashed border-slate-300 bg-slate-50 p-4 lg:col-span-5">
            <div className="mb-2 flex items-center gap-1.5 text-xs font-medium text-slate-500">
              <Barcode className="h-3.5 w-3.5" /> Live Tag Preview
            </div>
            {previewQuery.isLoading ? (
              <div className="flex h-32 items-center justify-center text-xs text-slate-400">
                <RefreshCw className="mr-1.5 h-4 w-4 animate-spin" /> Preparing barcode preview...
              </div>
            ) : samplePreviewItem ? (
              <div className="flex w-full max-w-[230px] flex-col items-center rounded-md border border-slate-300 bg-white px-3 py-2.5 text-center shadow-xs">
                {includeStoreName && (
                  <p className="w-full truncate text-[10px] font-bold uppercase tracking-wider text-slate-700">
                    {samplePreviewItem.store_name}
                  </p>
                )}
                <p className="w-full truncate text-xs font-bold text-slate-900">
                  {samplePreviewItem.product_name}
                </p>
                {(includeAttributes || includeSku) && (
                  <p className="mb-1 w-full truncate text-[10px] text-slate-600">
                    {[
                      includeAttributes ? samplePreviewItem.variant_short : "",
                      includeSku ? samplePreviewItem.sku : "",
                    ]
                      .filter(Boolean)
                      .join(" • ")}
                  </p>
                )}
                <div className="my-0.5 flex w-full justify-center">
                  {renderBarcodeBarsSvg(samplePreviewItem.barcode)}
                </div>
                <p className="font-mono text-[10px] tracking-widest text-slate-800">
                  {samplePreviewItem.barcode}
                </p>
                {includePrice && (
                  <p className="mt-0.5 text-xs font-extrabold text-slate-900">
                    {samplePreviewItem.price_display}
                  </p>
                )}
              </div>
            ) : (
              <p className="text-xs text-slate-400">Set quantity &gt; 0 on at least one item to preview.</p>
            )}
          </div>
        </div>

        {/* Quantities per variant/item */}
        <div>
          <div className="mb-2 flex flex-wrap items-center justify-between gap-2">
            <div className="flex items-center gap-2">
              <h4 className="text-sm font-semibold text-slate-800">Items & Label Quantities</h4>
              <Badge status="info">{totalLabels} total labels</Badge>
            </div>
            <div className="flex flex-wrap items-center gap-1.5">
              <Button size="sm" variant="outline" onClick={() => setAllQuantities(1)}>
                1 each
              </Button>
              <Button size="sm" variant="outline" onClick={() => setAllQuantities(5)}>
                5 each
              </Button>
              <Button size="sm" variant="outline" onClick={matchStockQuantities}>
                <Sparkles className="h-3.5 w-3.5" /> Match On-Hand Stock
              </Button>
              <Button size="sm" variant="ghost" onClick={() => setAllQuantities(0)}>
                Clear
              </Button>
            </div>
          </div>

          <div className="max-h-64 overflow-y-auto rounded-lg border border-slate-200">
            <table className="w-full text-left text-sm">
              <thead className="sticky top-0 bg-slate-50 text-xs uppercase text-slate-500">
                <tr>
                  <th className="px-3 py-2">Variant / Item</th>
                  <th className="px-3 py-2">SKU</th>
                  <th className="px-3 py-2">Barcode</th>
                  <th className="px-3 py-2 text-right">On Hand</th>
                  <th className="px-3 py-2 text-right">Labels to Print</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100">
                {targets.map((t) => {
                  const key = t.variant_id || t.product_id;
                  const qty = quantities[key] ?? 0;
                  const resolvedItem = previewQuery.data?.items?.find(
                    (i) => (i.variant_id || i.product_id) === key,
                  );
                  const barcodeText = resolvedItem?.barcode || t.barcode;

                  return (
                    <tr key={key} className="hover:bg-slate-50/70">
                      <td className="px-3 py-2 font-medium text-slate-900">{t.label}</td>
                      <td className="px-3 py-2 font-mono text-xs text-slate-600">{t.sku}</td>
                      <td className="px-3 py-2 font-mono text-xs text-slate-600">
                        {barcodeText ? (
                          barcodeText
                        ) : (
                          <span className="text-warning-600">Auto-assigned on print</span>
                        )}
                      </td>
                      <td className="px-3 py-2 text-right text-xs text-slate-500">
                        {t.on_hand_quantity !== undefined ? t.on_hand_quantity : "-"}
                      </td>
                      <td className="px-3 py-2">
                        <div className="flex items-center justify-end gap-1">
                          <button aria-label="One less" title="One less"
                            type="button"
                            onClick={() =>
                              setQuantities((prev) => ({ ...prev, [key]: Math.max(0, (prev[key] ?? 0) - 1) }))
                            }
                            className="rounded border border-slate-200 p-1 text-slate-600 hover:bg-slate-100"
                          >
                            <Minus className="h-3 w-3" />
                          </button>
                          <input
                            type="number"
                            min={0}
                            max={500}
                            value={qty}
                            onChange={(e) =>
                              setQuantities((prev) => ({
                                ...prev,
                                [key]: Math.max(0, Math.min(500, Number(e.target.value) || 0)),
                              }))
                            }
                            className="h-7 w-16 rounded border border-slate-300 text-center text-xs font-medium"
                          />
                          <button aria-label="One more" title="One more"
                            type="button"
                            onClick={() =>
                              setQuantities((prev) => ({ ...prev, [key]: Math.min(500, (prev[key] ?? 0) + 1) }))
                            }
                            className="rounded border border-slate-200 p-1 text-slate-600 hover:bg-slate-100"
                          >
                            <Plus className="h-3 w-3" />
                          </button>
                        </div>
                      </td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>
        </div>
      </div>
    </Modal>
  );
}
