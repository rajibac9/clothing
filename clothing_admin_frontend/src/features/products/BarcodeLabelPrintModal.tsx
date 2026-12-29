import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { Download, Printer } from "lucide-react";
import { useEffect, useMemo, useState } from "react";

import { variantsApi } from "@/api/services/products";
import { QuantityStepper } from "@/components/patterns/PieceLines";
import { Alert } from "@/components/ui/Alert";
import { Button } from "@/components/ui/Button";
import { Modal } from "@/components/ui/Modal";
import { Select } from "@/components/ui/Field";
import { Skeleton } from "@/components/ui/Skeleton";
import { useToast } from "@/components/ui/ToastProvider";
import type { BarcodeLabelPreviewItem } from "@/types/products";
import { friendlyErrorMessage } from "@/utils/apiError";
import { formatNumber } from "@/utils/format";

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
  { value: "thermal_50x25", label: "Label printer, 50 x 25 mm" },
  { value: "thermal_38x25", label: "Label printer, 38 x 25 mm" },
  { value: "a4_24", label: "A4 sheet, 24 stickers" },
  { value: "a4_40", label: "A4 sheet, 40 stickers" },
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
        title: mode === "print" ? "The tags are open, ready to print" : "Tags saved",
      });
    },
    onError: (err) => {
      push({
        variant: "error",
        title: "Couldn't make the tags",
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

  const sample = previewQuery.data?.items?.[0];
  const parts: [string, boolean, (on: boolean) => void][] = [
    ["Shop name", includeStoreName, setIncludeStoreName],
    ["Size and color", includeAttributes, setIncludeAttributes],
    ["SKU", includeSku, setIncludeSku],
    ["Price", includePrice, setIncludePrice],
  ];

  return (
    <Modal
      open={open}
      onClose={onClose}
      title="Print price tags"
      description="A tag with a barcode for each piece. Scan it at the till to sell the piece."
      size="lg"
      footer={
        <>
          <Button variant="outline" disabled={!totalLabels || downloadMutation.isPending} loading={downloadMutation.isPending && downloadMutation.variables === "download"} onClick={() => downloadMutation.mutate("download")}>
            <Download className="h-4 w-4" /> Save as PDF
          </Button>
          <Button disabled={!totalLabels || downloadMutation.isPending} loading={downloadMutation.isPending && downloadMutation.variables === "print"} onClick={() => downloadMutation.mutate("print")}>
            <Printer className="h-4 w-4" /> Print {formatNumber(totalLabels)} {totalLabels === 1 ? "tag" : "tags"}
          </Button>
        </>
      }
    >
      <div className="flex flex-col gap-6">
        {previewQuery.isError && <Alert variant="danger">{friendlyErrorMessage(previewQuery.error)}</Alert>}

        <div className="grid gap-6 sm:grid-cols-[1fr_15rem]">
          <div className="flex flex-col gap-5">
            <Select label="Paper" value={template} onChange={(e) => setTemplate(e.target.value as LabelTemplateId)} options={TEMPLATE_OPTIONS} />
            <fieldset>
              <legend className="mb-2 text-sm font-medium text-slate-800">On the tag</legend>
              <div className="grid grid-cols-2 gap-2.5 text-sm text-slate-700">
                {parts.map(([label, on, change]) => (
                  <label key={label} className="flex items-center gap-2">
                    <input type="checkbox" checked={on} onChange={(e) => change(e.target.checked)} /> {label}
                  </label>
                ))}
              </div>
            </fieldset>
          </div>

          <div className="flex min-h-40 items-center justify-center rounded-xl bg-slate-100 p-4">
            {previewQuery.isLoading ? (
              <Skeleton className="h-28 w-full" />
            ) : sample ? (
              // Paper is white and its ink black, whatever the screen's theme is.
              <div className="flex w-full flex-col items-center rounded-md bg-[#fff] px-3 py-2.5 text-center text-[#14161c] shadow-card">
                {includeStoreName && <p className="w-full truncate text-[11px] font-semibold">{sample.store_name}</p>}
                <p className="w-full truncate text-xs font-bold">{sample.product_name}</p>
                {(includeAttributes || includeSku) && <p className="mb-1 w-full truncate text-[11px]">{[includeAttributes && sample.variant_short, includeSku && sample.sku].filter(Boolean).join(", ")}</p>}
                <div className="my-0.5 flex w-full justify-center">{renderBarcodeBarsSvg(sample.barcode)}</div>
                <p className="text-[11px] tracking-widest tabular-nums">{sample.barcode}</p>
                {includePrice && <p className="mt-0.5 text-sm font-bold">{sample.price_display}</p>}
              </div>
            ) : (
              <p className="text-center text-[13px] text-slate-500">Say how many below, and the tag shows here.</p>
            )}
          </div>
        </div>

        <div>
          <div className="mb-1 flex flex-wrap items-center justify-between gap-2">
            <h3 className="text-sm font-semibold text-slate-900">How many of each</h3>
            <div className="flex flex-wrap items-center gap-1.5">
              <Button size="sm" variant="outline" onClick={() => setAllQuantities(1)}>
                One each
              </Button>
              <Button size="sm" variant="outline" onClick={matchStockQuantities}>
                One for every piece
              </Button>
              <Button size="sm" variant="ghost" onClick={() => setAllQuantities(0)}>
                None
              </Button>
            </div>
          </div>
          <ul className="max-h-72 divide-y divide-slate-100 overflow-y-auto">
            {targets.map((t) => {
              const key = t.variant_id || t.product_id;
              const code = previewQuery.data?.items?.find((i) => (i.variant_id || i.product_id) === key)?.barcode || t.barcode;
              return (
                <li key={key} className="flex items-center gap-4 py-2.5 text-sm">
                  <div className="min-w-0 flex-1">
                    <p className="truncate font-medium text-slate-900">{t.label}</p>
                    <p className="truncate text-[13px] text-slate-500">{[t.sku, code || "gets a barcode when you print", t.on_hand_quantity !== undefined && `${formatNumber(t.on_hand_quantity)} on the shelf`].filter(Boolean).join(" · ")}</p>
                  </div>
                  <QuantityStepper least={0} label={`Tags for ${t.label}`} value={String(quantities[key] ?? 0)} onChange={(v) => setQuantities((q) => ({ ...q, [key]: Math.max(0, Math.min(500, Math.round(Number(v)) || 0)) }))} />
                </li>
              );
            })}
          </ul>
        </div>
      </div>
    </Modal>
  );
}
