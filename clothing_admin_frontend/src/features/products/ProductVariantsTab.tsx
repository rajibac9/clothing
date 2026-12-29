import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import {
  Barcode,
  CheckSquare,
  Grid,
  Layers,
  List,
  PackagePlus,
  Pencil,
  Power,
  Printer,
  Trash2,
  Wand2,
  X,
} from "lucide-react";
import { useEffect, useState } from "react";

import { inventoryApi } from "@/api/services/inventory";
import { warehousesApi } from "@/api/services/org";
import { productsApi, variantsApi } from "@/api/services/products";
import { Alert } from "@/components/ui/Alert";
import { Badge } from "@/components/ui/Badge";
import { Button } from "@/components/ui/Button";
import { Card, CardBody, CardHeader } from "@/components/ui/Card";
import { ConfirmDialog } from "@/components/ui/ConfirmDialog";
import { Input, Select } from "@/components/ui/Field";
import { Modal } from "@/components/ui/Modal";
import { Skeleton } from "@/components/ui/Skeleton";
import { useToast } from "@/components/ui/ToastProvider";
import { PERMISSIONS } from "@/constants/permissions";
import { Can } from "@/permissions/Can";
import type { Product, ProductVariant } from "@/types/products";
import { friendlyErrorMessage } from "@/utils/apiError";
import { formatMoney, formatNumber } from "@/utils/format";
import { statusVariant } from "@/utils/statusVariant";
import { BarcodeLabelPrintModal, type PrintableLabelTarget } from "./BarcodeLabelPrintModal";
import { BulkVariantGeneratorModal } from "./BulkVariantGeneratorModal";

interface ProductVariantsTabProps {
  product: Product;
}

type DeleteConfirmTarget =
  | { mode: "single"; variant: ProductVariant }
  | { mode: "selected"; ids: string[] }
  | { mode: "all"; count: number };

export function ProductVariantsTab({ product }: ProductVariantsTabProps) {
  const { push } = useToast();
  const queryClient = useQueryClient();

  const [warehouseId, setWarehouseId] = useState("");
  const [viewMode, setViewMode] = useState<"matrix" | "table">("matrix");
  const [bulkOpen, setBulkOpen] = useState(false);
  const [printTargets, setPrintTargets] = useState<PrintableLabelTarget[] | null>(null);
  const [editingVariant, setEditingVariant] = useState<ProductVariant | null>(null);
  const [selectedIds, setSelectedIds] = useState<string[]>([]);
  const [deleteTarget, setDeleteTarget] = useState<DeleteConfirmTarget | null>(null);

  const warehousesQuery = useQuery({
    queryKey: ["warehouses", "options"],
    queryFn: () => warehousesApi.list({ page_size: 100 }),
  });

  const matrixQuery = useQuery({
    queryKey: ["product-matrix", product.id, warehouseId],
    queryFn: () => productsApi.getMatrix(product.id, warehouseId ? { warehouse: warehouseId } : undefined),
  });

  const invalidateAfterVariantChange = () => {
    void queryClient.invalidateQueries({ queryKey: ["product-matrix", product.id] });
    void queryClient.invalidateQueries({ queryKey: ["products", product.id] });
    void queryClient.invalidateQueries({ queryKey: ["products"] });
    void queryClient.invalidateQueries({ queryKey: ["inventory-balances"] });
  };

  const generateBarcodesMutation = useMutation({
    mutationFn: () => productsApi.generateBarcodes(product.id),
    onSuccess: (res) => {
      invalidateAfterVariantChange();
      push({
        variant: "success",
        title:
          res.updated_variants_count > 0
            ? `Generated barcodes for ${res.updated_variants_count} variant(s)`
            : "All variants already have barcodes assigned",
      });
    },
    onError: (err) =>
      push({ variant: "error", title: "Couldn't generate barcodes", description: friendlyErrorMessage(err) }),
  });

  const deleteVariantsMutation = useMutation({
    mutationFn: async (target: DeleteConfirmTarget) => {
      if (target.mode === "single") {
        return productsApi.bulkDeleteVariants(product.id, { variant_ids: [target.variant.id] });
      }
      if (target.mode === "selected") {
        return productsApi.bulkDeleteVariants(product.id, { variant_ids: target.ids });
      }
      return productsApi.bulkDeleteVariants(product.id, { delete_all: true });
    },
    onSuccess: (res, target) => {
      invalidateAfterVariantChange();
      setDeleteTarget(null);
      setEditingVariant(null);
      if (target.mode === "all") {
        setSelectedIds([]);
      } else if (target.mode === "selected") {
        setSelectedIds([]);
      } else if (target.mode === "single") {
        setSelectedIds((prev) => prev.filter((id) => id !== target.variant.id));
      }

      const detailParts: string[] = [];
      if (res.hard_deleted_count > 0) {
        detailParts.push(`${res.hard_deleted_count} permanently removed`);
      }
      if (res.archived_count > 0) {
        detailParts.push(`${res.archived_count} archived (ledger history preserved, SKU/combination freed)`);
      }

      push({
        variant: "success",
        title:
          target.mode === "single"
            ? `Deleted variant "${target.variant.sku}"`
            : `Deleted ${res.deleted_count} variant(s)`,
        description: detailParts.length > 0 ? detailParts.join(" • ") : undefined,
      });
    },
    onError: (err) =>
      push({
        variant: "error",
        title: "Couldn't delete variant(s)",
        description: friendlyErrorMessage(err),
      }),
  });

  if (matrixQuery.isLoading) {
    return <Skeleton className="h-72 w-full" />;
  }

  if (matrixQuery.isError || !matrixQuery.data) {
    return <Alert variant="danger">{friendlyErrorMessage(matrixQuery.error)}</Alert>;
  }

  const matrix = matrixQuery.data;
  const variants = matrix.variants ?? [];
  const has2DMatrix = Boolean(matrix.row_axis && matrix.col_axis && matrix.axes.length === 2);

  const allVariantIds = variants.map((v) => v.id);
  const allSelected = variants.length > 0 && selectedIds.length === variants.length;

  const toggleSelectAll = () => {
    if (allSelected) {
      setSelectedIds([]);
    } else {
      setSelectedIds(allVariantIds);
    }
  };

  const toggleSelectOne = (id: string) => {
    setSelectedIds((prev) => (prev.includes(id) ? prev.filter((item) => item !== id) : [...prev, id]));
  };

  const openPrintAll = () => {
    if (variants.length === 0) {
      setPrintTargets([
        {
          variant_id: null,
          product_id: product.id,
          label: product.name,
          sku: product.sku,
          barcode: product.barcode,
          selling_price: product.selling_price,
          default_quantity: 1,
        },
      ]);
      return;
    }
    setPrintTargets(
      variants.map((v) => ({
        variant_id: v.id,
        product_id: product.id,
        label: v.display_name,
        sku: v.sku,
        barcode: v.barcode,
        selling_price: v.effective_selling_price,
        on_hand_quantity: Number(v.on_hand_quantity ?? 0),
        default_quantity: 1,
      })),
    );
  };

  const openPrintSelected = () => {
    const chosen = variants.filter((v) => selectedIds.includes(v.id));
    if (chosen.length === 0) return;
    setPrintTargets(
      chosen.map((v) => ({
        variant_id: v.id,
        product_id: product.id,
        label: v.display_name,
        sku: v.sku,
        barcode: v.barcode,
        selling_price: v.effective_selling_price,
        on_hand_quantity: Number(v.on_hand_quantity ?? 0),
        default_quantity: 1,
      })),
    );
  };

  const confirmDialogTitle =
    deleteTarget?.mode === "single"
      ? `Delete variant "${deleteTarget.variant.sku}"?`
      : deleteTarget?.mode === "selected"
        ? `Delete ${deleteTarget.ids.length} selected variant(s)?`
        : deleteTarget?.mode === "all"
          ? `Delete all ${deleteTarget.count} variants of "${product.name}"?`
          : "Delete variants?";

  const confirmDialogDescription =
    deleteTarget?.mode === "single"
      ? `This will remove "${deleteTarget.variant.display_name}" (${deleteTarget.variant.sku}). If this variant has prior stock or sales history, its ledger records will be safely preserved while freeing its SKU, barcode, and Size/Color combination so you can recreate it anytime.`
      : deleteTarget?.mode === "selected"
        ? `This will remove the ${deleteTarget.ids.length} selected variant(s). Any variant without ledger history will be permanently deleted, and variants with stock/order history will be archived with their SKUs and Size/Color combinations freed.`
        : `This will remove all ${deleteTarget?.mode === "all" ? deleteTarget.count : ""} variants of "${product.name}". Unreferenced variants will be permanently deleted, and any variants with ledger history will be archived with their SKUs and Size/Color combinations freed for reuse.`;

  return (
    <div className="flex flex-col gap-4">
      {/* Summary KPI Bar */}
      <div className="grid grid-cols-2 gap-3 sm:grid-cols-5">
        <StatCard label="Total Variants" value={String(matrix.totals.total_variants)} sub={`${matrix.totals.active_variants} active`} />
        <StatCard label="On-Hand Stock" value={formatNumber(matrix.totals.total_on_hand)} sub="Units across warehouses" />
        <StatCard label="Available Stock" value={formatNumber(matrix.totals.total_available)} sub={`${formatNumber(matrix.totals.total_reserved)} reserved`} />
        <StatCard
          label="Low Stock Variants"
          value={String(matrix.totals.low_stock_variants)}
          sub="At or below reorder level"
          tone={matrix.totals.low_stock_variants > 0 ? "warning" : "default"}
        />
        <StatCard
          label="Out of Stock"
          value={String(matrix.totals.out_of_stock_variants)}
          sub="0 units on hand"
          tone={matrix.totals.out_of_stock_variants > 0 ? "danger" : "default"}
        />
      </div>

      {/* Action & Filter Toolbar */}
      <Card>
        <CardBody className="flex flex-wrap items-center justify-between gap-3">
          <div className="flex flex-wrap items-center gap-3">
            <div className="w-52">
              <Select
                placeholder="All Warehouses"
                value={warehouseId}
                onChange={(e) => setWarehouseId(e.target.value)}
                options={(warehousesQuery.data?.results ?? []).map((w) => ({ value: w.id, label: w.name }))}
              />
            </div>

            {variants.length > 0 && (
              <div className="inline-flex rounded-lg border border-slate-200 bg-slate-50 p-0.5">
                <button
                  type="button"
                  onClick={() => setViewMode("matrix")}
                  className={`flex items-center gap-1.5 rounded-md px-3 py-1.5 text-xs font-medium transition-colors ${
                    viewMode === "matrix"
                      ? "bg-white text-slate-900 shadow-2xs"
                      : "text-slate-600 hover:text-slate-900"
                  }`}
                >
                  <Grid className="h-3.5 w-3.5" /> Matrix View
                </button>
                <button
                  type="button"
                  onClick={() => setViewMode("table")}
                  className={`flex items-center gap-1.5 rounded-md px-3 py-1.5 text-xs font-medium transition-colors ${
                    viewMode === "table"
                      ? "bg-white text-slate-900 shadow-2xs"
                      : "text-slate-600 hover:text-slate-900"
                  }`}
                >
                  <List className="h-3.5 w-3.5" /> Table View ({variants.length})
                </button>
              </div>
            )}
          </div>

          <div className="flex flex-wrap items-center gap-2">
            {variants.length > 0 && (
              <Can code={[PERMISSIONS.variant.delete, PERMISSIONS.variant.archive]}>
                <Button
                  size="sm"
                  variant="outline"
                  className="border-red-200 text-red-600 hover:bg-red-50 hover:text-red-700"
                  onClick={() => setDeleteTarget({ mode: "all", count: variants.length })}
                >
                  <Trash2 className="h-4 w-4" /> Delete All ({variants.length})
                </Button>
              </Can>
            )}
            <Can code={PERMISSIONS.variant.update}>
              <Button
                size="sm"
                variant="outline"
                loading={generateBarcodesMutation.isPending}
                onClick={() => generateBarcodesMutation.mutate()}
              >
                <Barcode className="h-4 w-4" /> Auto-Assign Barcodes
              </Button>
            </Can>
            <Button size="sm" variant="outline" onClick={openPrintAll}>
              <Printer className="h-4 w-4" /> Print Barcode Labels
            </Button>
            <Can code={PERMISSIONS.variant.create}>
              <Button size="sm" onClick={() => setBulkOpen(true)}>
                <Wand2 className="h-4 w-4" /> Bulk Generate Size / Color
              </Button>
            </Can>
          </div>
        </CardBody>
      </Card>

      {/* Multi-Select Batch Action Bar */}
      {selectedIds.length > 0 && (
        <div className="flex flex-wrap items-center justify-between gap-3 rounded-lg border border-brand-200 bg-brand-50/70 px-4 py-2.5">
          <div className="flex items-center gap-2 text-sm font-medium text-brand-900">
            <CheckSquare className="h-4 w-4 text-brand-600" />
            <span>{selectedIds.length} variant(s) selected</span>
          </div>
          <div className="flex flex-wrap items-center gap-2">
            <Button size="sm" variant="outline" onClick={openPrintSelected}>
              <Printer className="h-3.5 w-3.5" /> Print Selected Labels ({selectedIds.length})
            </Button>
            <Can code={[PERMISSIONS.variant.delete, PERMISSIONS.variant.archive]}>
              <Button
                size="sm"
                variant="danger"
                onClick={() => setDeleteTarget({ mode: "selected", ids: selectedIds })}
              >
                <Trash2 className="h-3.5 w-3.5" /> Delete Selected ({selectedIds.length})
              </Button>
            </Can>
            <Button size="sm" variant="ghost" onClick={() => setSelectedIds([])}>
              <X className="h-3.5 w-3.5" /> Clear
            </Button>
          </div>
        </div>
      )}

      {/* Empty State */}
      {variants.length === 0 ? (
        <Card>
          <CardBody className="flex flex-col items-center justify-center py-12 text-center">
            <div className="mb-3 flex h-12 w-12 items-center justify-center rounded-full bg-brand-50 text-brand-600">
              <Layers className="h-6 w-6" />
            </div>
            <h3 className="text-base font-semibold text-slate-900">No Size / Color Variants Created Yet</h3>
            <p className="mt-1 max-w-md text-sm text-slate-500">
              Generate a full clothing size and color matrix (e.g. S, M, L, XL × Black, White, Red) with automatic
              SKUs, barcodes, and opening stock in seconds.
            </p>
            <div className="mt-4 flex items-center gap-2">
              <Can code={PERMISSIONS.variant.create}>
                <Button onClick={() => setBulkOpen(true)}>
                  <Wand2 className="h-4 w-4" /> Bulk Generate Size / Color Matrix
                </Button>
              </Can>
            </div>
          </CardBody>
        </Card>
      ) : viewMode === "matrix" && has2DMatrix && matrix.row_axis && matrix.col_axis ? (
        /* 2D Size x Color Matrix Grid */
        <Card>
          <CardHeader
            title={`${matrix.row_axis.name} × ${matrix.col_axis.name} Stock & Pricing Matrix`}
            description="Click any cell to edit SKU, price, barcode, adjust stock, or delete a single variant."
          />
          <CardBody className="overflow-x-auto">
            <table className="w-full border-collapse text-left text-xs">
              <thead>
                <tr className="border-b border-slate-200 bg-slate-50">
                  <th className="border-r border-slate-200 px-3 py-2.5 font-semibold uppercase tracking-wider text-slate-600">
                    {matrix.row_axis.name} \ {matrix.col_axis.name}
                  </th>
                  {matrix.col_axis.options.map((colOpt) => (
                    <th
                      key={colOpt.code}
                      className="min-w-[155px] border-r border-slate-200 px-3 py-2.5 text-center font-semibold text-slate-800"
                    >
                      {colOpt.value}
                    </th>
                  ))}
                  <th className="bg-slate-100 px-3 py-2.5 text-right font-semibold text-slate-700">
                    Row Total
                  </th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-200">
                {matrix.row_axis.options.map((rowOpt) => {
                  let rowStock = 0;
                  return (
                    <tr key={rowOpt.code} className="hover:bg-slate-50/40">
                      <td className="border-r border-slate-200 bg-slate-50/70 px-3 py-3 font-bold text-slate-900">
                        {rowOpt.value}
                      </td>
                      {matrix.col_axis!.options.map((colOpt) => {
                        const cellKey = `${rowOpt.code}:${colOpt.code}`;
                        const cellVariant = matrix.cells[cellKey];
                        if (cellVariant) {
                          rowStock += Number(cellVariant.on_hand_quantity ?? 0);
                        }
                        return (
                          <td
                            key={colOpt.code}
                            className="border-r border-slate-200 p-2 align-top"
                          >
                            {cellVariant ? (
                              <div
                                className={`group relative flex w-full flex-col gap-1 rounded-lg border p-2 text-left transition-all hover:shadow-xs ${
                                  cellVariant.status !== "active"
                                    ? "border-slate-200 bg-slate-100/70 opacity-60"
                                    : cellVariant.is_out_of_stock
                                      ? "border-red-200 bg-red-50/40 hover:border-red-300"
                                      : cellVariant.is_low_stock
                                        ? "border-amber-200 bg-amber-50/40 hover:border-amber-300"
                                        : "border-emerald-200 bg-emerald-50/30 hover:border-emerald-300"
                                }`}
                              >
                                <div className="flex items-center justify-between gap-1">
                                  <button
                                    type="button"
                                    onClick={() => setEditingVariant(cellVariant)}
                                    className="flex flex-1 items-center justify-between gap-1 text-left"
                                  >
                                    <Badge
                                      status={
                                        cellVariant.is_out_of_stock
                                          ? "danger"
                                          : cellVariant.is_low_stock
                                            ? "warning"
                                            : "success"
                                      }
                                    >
                                      {formatNumber(cellVariant.on_hand_quantity ?? "0")} in stock
                                    </Badge>
                                    <Pencil className="h-3 w-3 text-slate-400" />
                                  </button>
                                  <Can code={[PERMISSIONS.variant.delete, PERMISSIONS.variant.archive]}>
                                    <button
                                      type="button"
                                      title={`Delete ${cellVariant.sku}`}
                                      onClick={(e) => {
                                        e.stopPropagation();
                                        setDeleteTarget({ mode: "single", variant: cellVariant });
                                      }}
                                      className="rounded p-0.5 text-slate-400 opacity-0 transition-opacity hover:bg-red-100 hover:text-red-600 group-hover:opacity-100"
                                    >
                                      <Trash2 className="h-3 w-3" />
                                    </button>
                                  </Can>
                                </div>
                                <button
                                  type="button"
                                  onClick={() => setEditingVariant(cellVariant)}
                                  className="flex flex-col gap-0.5 text-left"
                                >
                                  <p className="truncate font-mono text-[11px] font-medium text-slate-700">
                                    {cellVariant.sku}
                                  </p>
                                  <div className="flex items-center justify-between text-[11px] text-slate-600">
                                    <span className="font-semibold text-slate-900">
                                      {formatMoney(cellVariant.effective_selling_price)}
                                    </span>
                                    {cellVariant.barcode && (
                                      <span className="font-mono text-[10px] text-slate-400">
                                        #{cellVariant.barcode.slice(-4)}
                                      </span>
                                    )}
                                  </div>
                                </button>
                              </div>
                            ) : (
                              <div className="flex h-16 items-center justify-center rounded-lg border border-dashed border-slate-200 text-[11px] text-slate-400">
                                —
                              </div>
                            )}
                          </td>
                        );
                      })}
                      <td className="bg-slate-50/80 px-3 py-3 text-right font-bold text-slate-800">
                        {formatNumber(String(rowStock))}
                      </td>
                    </tr>
                  );
                })}
              </tbody>
              <tfoot>
                <tr className="border-t-2 border-slate-200 bg-slate-100 font-bold text-slate-800">
                  <td className="border-r border-slate-200 px-3 py-2.5">Column Total</td>
                  {matrix.col_axis.options.map((colOpt) => {
                    const colTotal = matrix.row_axis!.options.reduce((sum, rowOpt) => {
                      const v = matrix.cells[`${rowOpt.code}:${colOpt.code}`];
                      return sum + (v ? Number(v.on_hand_quantity ?? 0) : 0);
                    }, 0);
                    return (
                      <td key={colOpt.code} className="border-r border-slate-200 px-3 py-2.5 text-center">
                        {formatNumber(String(colTotal))}
                      </td>
                    );
                  })}
                  <td className="px-3 py-2.5 text-right text-brand-700">
                    {formatNumber(matrix.totals.total_on_hand)}
                  </td>
                </tr>
              </tfoot>
            </table>
          </CardBody>
        </Card>
      ) : null}

      {/* Always show Variant Table when in Table mode OR when 1D/3D attributes */}
      {(viewMode === "table" || (!has2DMatrix && variants.length > 0)) && (
        <Card>
          <CardHeader
            title="All Product Variants"
            description="Select one or multiple variants to print barcode labels or delete in bulk."
          />
          <CardBody className="overflow-x-auto p-0">
            <table className="w-full text-left text-sm">
              <thead className="border-b border-slate-200 bg-slate-50 text-xs uppercase text-slate-500">
                <tr>
                  <th className="w-10 px-4 py-3">
                    <input
                      type="checkbox"
                      aria-label="Select all variants"
                      checked={allSelected}
                      onChange={toggleSelectAll}
                      className="h-4 w-4 rounded border-slate-300 text-brand-600 focus:ring-brand-500"
                    />
                  </th>
                  <th className="px-4 py-3">Attributes</th>
                  <th className="px-4 py-3">SKU</th>
                  <th className="px-4 py-3">Barcode</th>
                  <th className="px-4 py-3 text-right">Selling Price</th>
                  <th className="px-4 py-3 text-right">On Hand</th>
                  <th className="px-4 py-3 text-right">Available</th>
                  <th className="px-4 py-3">Status</th>
                  <th className="px-4 py-3 text-right">Actions</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100">
                {variants.map((v) => {
                  const isSelected = selectedIds.includes(v.id);
                  return (
                    <tr
                      key={v.id}
                      className={isSelected ? "bg-brand-50/40 hover:bg-brand-50/60" : "hover:bg-slate-50/70"}
                    >
                      <td className="px-4 py-3">
                        <input
                          type="checkbox"
                          aria-label={`Select variant ${v.sku}`}
                          checked={isSelected}
                          onChange={() => toggleSelectOne(v.id)}
                          className="h-4 w-4 rounded border-slate-300 text-brand-600 focus:ring-brand-500"
                        />
                      </td>
                      <td className="px-4 py-3">
                        <div className="flex flex-wrap gap-1">
                          {v.attributes.length > 0 ? (
                            v.attributes.map((a) => (
                              <span
                                key={a.attribute_code}
                                className="inline-flex items-center rounded-md border border-slate-200 bg-slate-50 px-2 py-0.5 text-xs font-medium text-slate-700"
                              >
                                {a.attribute_name}: <strong className="ml-1">{a.option_value}</strong>
                              </span>
                            ))
                          ) : (
                            <span className="text-xs text-slate-500">Default</span>
                          )}
                        </div>
                      </td>
                      <td className="px-4 py-3 font-mono text-xs font-medium text-slate-800">{v.sku}</td>
                      <td className="px-4 py-3 font-mono text-xs text-slate-600">{v.barcode || "—"}</td>
                      <td className="px-4 py-3 text-right font-medium text-slate-900">
                        {formatMoney(v.effective_selling_price)}
                      </td>
                      <td className="px-4 py-3 text-right">
                        <Badge
                          status={
                            v.is_out_of_stock ? "danger" : v.is_low_stock ? "warning" : "success"
                          }
                        >
                          {formatNumber(v.on_hand_quantity ?? "0")}
                        </Badge>
                      </td>
                      <td className="px-4 py-3 text-right text-slate-600">
                        {formatNumber(v.available_quantity ?? "0")}
                      </td>
                      <td className="px-4 py-3">
                        <Badge status={statusVariant(v.status)}>{v.status}</Badge>
                      </td>
                      <td className="px-4 py-3">
                        <div className="flex items-center justify-end gap-1.5">
                          <Button size="sm" variant="outline" onClick={() => setEditingVariant(v)}>
                            <Pencil className="h-3.5 w-3.5" /> Edit / Stock
                          </Button>
                          <Button
                            size="sm"
                            variant="ghost"
                            title="Print barcode label"
                            onClick={() =>
                              setPrintTargets([
                                {
                                  variant_id: v.id,
                                  product_id: product.id,
                                  label: v.display_name,
                                  sku: v.sku,
                                  barcode: v.barcode,
                                  selling_price: v.effective_selling_price,
                                  on_hand_quantity: Number(v.on_hand_quantity ?? 0),
                                  default_quantity: 1,
                                },
                              ])
                            }
                          >
                            <Printer className="h-3.5 w-3.5" />
                          </Button>
                          <Can code={[PERMISSIONS.variant.delete, PERMISSIONS.variant.archive]}>
                            <Button
                              size="sm"
                              variant="ghost"
                              title={`Delete variant ${v.sku}`}
                              className="text-red-600 hover:bg-red-50 hover:text-red-700"
                              onClick={() => setDeleteTarget({ mode: "single", variant: v })}
                            >
                              <Trash2 className="h-3.5 w-3.5" />
                            </Button>
                          </Can>
                        </div>
                      </td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </CardBody>
        </Card>
      )}

      {/* Modals */}
      <BulkVariantGeneratorModal open={bulkOpen} onClose={() => setBulkOpen(false)} product={product} />

      {printTargets && (
        <BarcodeLabelPrintModal
          open={Boolean(printTargets)}
          onClose={() => setPrintTargets(null)}
          productId={product.id}
          targets={printTargets}
        />
      )}

      {editingVariant && (
        <VariantEditAndStockModal
          variant={editingVariant}
          product={product}
          defaultWarehouseId={warehouseId || warehousesQuery.data?.results?.[0]?.id || ""}
          warehouses={warehousesQuery.data?.results ?? []}
          onClose={() => setEditingVariant(null)}
          onRequestDelete={(variantToDelete) => setDeleteTarget({ mode: "single", variant: variantToDelete })}
        />
      )}

      <ConfirmDialog
        open={Boolean(deleteTarget)}
        title={confirmDialogTitle}
        description={confirmDialogDescription}
        confirmLabel={
          deleteTarget?.mode === "single"
            ? "Delete Variant"
            : deleteTarget?.mode === "selected"
              ? `Delete ${deleteTarget.ids.length} Variant(s)`
              : "Delete All Variants"
        }
        destructive
        loading={deleteVariantsMutation.isPending}
        onConfirm={() => {
          if (deleteTarget) {
            deleteVariantsMutation.mutate(deleteTarget);
          }
        }}
        onCancel={() => setDeleteTarget(null)}
      />
    </div>
  );
}

function StatCard({
  label,
  value,
  sub,
  tone = "default",
}: {
  label: string;
  value: string;
  sub: string;
  tone?: "default" | "warning" | "danger";
}) {
  const borderClass =
    tone === "danger"
      ? "border-red-200 bg-red-50/40"
      : tone === "warning"
        ? "border-amber-200 bg-amber-50/40"
        : "border-slate-200 bg-white";

  return (
    <div className={`rounded-lg border p-3.5 ${borderClass}`}>
      <p className="text-xs font-medium uppercase tracking-wide text-slate-500">{label}</p>
      <p className="mt-1 text-xl font-bold text-slate-900">{value}</p>
      <p className="text-[11px] text-slate-500">{sub}</p>
    </div>
  );
}

interface VariantEditAndStockModalProps {
  variant: ProductVariant;
  product: Product;
  defaultWarehouseId: string;
  warehouses: { id: string; name: string }[];
  onClose: () => void;
  onRequestDelete: (variant: ProductVariant) => void;
}

function VariantEditAndStockModal({
  variant,
  product,
  defaultWarehouseId,
  warehouses,
  onClose,
  onRequestDelete,
}: VariantEditAndStockModalProps) {
  const { push } = useToast();
  const queryClient = useQueryClient();

  const [sku, setSku] = useState(variant.sku);
  const [barcode, setBarcode] = useState(variant.barcode);
  const [costPrice, setCostPrice] = useState(variant.cost_price ?? variant.effective_cost_price ?? "");
  const [sellingPrice, setSellingPrice] = useState(variant.selling_price ?? variant.effective_selling_price ?? "");

  const [stockWarehouseId, setStockWarehouseId] = useState(defaultWarehouseId);
  const [stockAction, setStockAction] = useState<"receive" | "adjust_in" | "adjust_out" | "opening">("receive");
  const [stockQty, setStockQty] = useState("");
  const [stockReason, setStockReason] = useState("Retail variant stock update");

  useEffect(() => {
    if (!stockWarehouseId && warehouses.length > 0) {
      setStockWarehouseId(warehouses[0].id);
    }
  }, [stockWarehouseId, warehouses]);

  const invalidateAll = () => {
    void queryClient.invalidateQueries({ queryKey: ["product-matrix", product.id] });
    void queryClient.invalidateQueries({ queryKey: ["products", product.id] });
    void queryClient.invalidateQueries({ queryKey: ["inventory-balances"] });
  };

  const updateMutation = useMutation({
    mutationFn: () =>
      variantsApi.update(variant.id, {
        sku,
        barcode,
        cost_price: costPrice ? costPrice : null,
        selling_price: sellingPrice ? sellingPrice : null,
      }),
    onSuccess: () => {
      invalidateAll();
      push({ variant: "success", title: "Variant details updated" });
      onClose();
    },
    onError: (err) =>
      push({ variant: "error", title: "Couldn't update variant", description: friendlyErrorMessage(err) }),
  });

  const toggleStatusMutation = useMutation({
    mutationFn: () =>
      variant.status === "active" ? variantsApi.deactivate(variant.id) : variantsApi.activate(variant.id),
    onSuccess: () => {
      invalidateAll();
      push({ variant: "success", title: "Variant status updated" });
      onClose();
    },
    onError: (err) =>
      push({ variant: "error", title: "Couldn't change status", description: friendlyErrorMessage(err) }),
  });

  const stockMutation = useMutation({
    mutationFn: async () => {
      const payload = {
        warehouse_id: stockWarehouseId,
        variant_id: variant.id,
        quantity: stockQty,
        reason: stockReason,
      };
      if (stockAction === "receive") {
        await inventoryApi.receiveStock(payload);
      } else if (stockAction === "opening") {
        await inventoryApi.openingStock(payload);
      } else if (stockAction === "adjust_in") {
        await inventoryApi.adjustStock({ ...payload, direction: "in" });
      } else {
        await inventoryApi.adjustStock({ ...payload, direction: "out" });
      }
    },
    onSuccess: () => {
      invalidateAll();
      setStockQty("");
      push({ variant: "success", title: "Variant stock updated" });
      onClose();
    },
    onError: (err) =>
      push({ variant: "error", title: "Stock operation failed", description: friendlyErrorMessage(err) }),
  });

  return (
    <Modal
      open
      onClose={onClose}
      title={variant.display_name}
      description={`SKU: ${variant.sku} • On Hand: ${formatNumber(variant.on_hand_quantity ?? "0")}`}
      size="lg"
      footer={
        <div className="flex w-full flex-wrap items-center justify-between gap-2">
          <div className="flex items-center gap-2">
            <Can code={[PERMISSIONS.variant.delete, PERMISSIONS.variant.archive]}>
              <Button
                variant="danger"
                onClick={() => onRequestDelete(variant)}
              >
                <Trash2 className="h-4 w-4" /> Delete Variant
              </Button>
            </Can>
            <Can code={PERMISSIONS.variant.activate}>
              <Button
                variant="outline"
                loading={toggleStatusMutation.isPending}
                onClick={() => toggleStatusMutation.mutate()}
              >
                <Power className="h-4 w-4" />
                {variant.status === "active" ? "Deactivate" : "Activate"}
              </Button>
            </Can>
          </div>
          <div className="flex items-center gap-2">
            <Button variant="outline" onClick={onClose}>
              Cancel
            </Button>
            <Can code={PERMISSIONS.variant.update}>
              <Button loading={updateMutation.isPending} onClick={() => updateMutation.mutate()}>
                Save Variant Details
              </Button>
            </Can>
          </div>
        </div>
      }
    >
      <div className="flex flex-col gap-5">
        <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
          <Input label="Variant SKU" value={sku} onChange={(e) => setSku(e.target.value)} />
          <Input label="Barcode" value={barcode} onChange={(e) => setBarcode(e.target.value)} />
          <Input
            label="Cost Price Override"
            type="number"
            step="0.01"
            value={costPrice}
            onChange={(e) => setCostPrice(e.target.value)}
          />
          <Input
            label="Selling Price Override"
            type="number"
            step="0.01"
            value={sellingPrice}
            onChange={(e) => setSellingPrice(e.target.value)}
          />
        </div>

        {/* Warehouse Breakdown */}
        {variant.warehouses && variant.warehouses.length > 0 && (
          <div className="rounded-lg border border-slate-200 bg-slate-50 p-3">
            <p className="mb-2 text-xs font-semibold uppercase tracking-wide text-slate-500">
              Current Stock by Warehouse
            </p>
            <div className="divide-y divide-slate-200 text-xs">
              {variant.warehouses.map((w) => (
                <div key={w.warehouse_id} className="flex items-center justify-between py-1.5">
                  <span className="font-medium text-slate-800">
                    {w.warehouse_name} {w.branch_name ? `(${w.branch_name})` : ""}
                  </span>
                  <div className="flex items-center gap-3 text-slate-600">
                    <span>On Hand: <strong>{formatNumber(w.on_hand_quantity)}</strong></span>
                    <span>Available: <strong>{formatNumber(w.available_quantity)}</strong></span>
                    <span>Reorder Level: <strong>{formatNumber(w.reorder_level)}</strong></span>
                  </div>
                </div>
              ))}
            </div>
          </div>
        )}

        {/* Quick Variant Stock Movement */}
        <Can code={PERMISSIONS.inventoryStock.receive}>
          <div className="rounded-lg border border-slate-200 bg-white p-4">
            <h4 className="mb-3 flex items-center gap-1.5 text-sm font-semibold text-slate-900">
              <PackagePlus className="h-4 w-4 text-brand-600" /> Quick Variant Stock Action
            </h4>
            <div className="grid grid-cols-1 gap-3 sm:grid-cols-3">
              <Select
                label="Warehouse"
                value={stockWarehouseId}
                onChange={(e) => setStockWarehouseId(e.target.value)}
                options={warehouses.map((w) => ({ value: w.id, label: w.name }))}
              />
              <Select
                label="Operation"
                value={stockAction}
                onChange={(e) =>
                  setStockAction(e.target.value as "receive" | "adjust_in" | "adjust_out" | "opening")
                }
                options={[
                  { value: "receive", label: "Receive Stock (+)" },
                  { value: "adjust_in", label: "Adjust Stock In (+)" },
                  { value: "adjust_out", label: "Adjust Stock Out (-)" },
                  { value: "opening", label: "Set Opening Stock" },
                ]}
              />
              <Input
                label="Quantity"
                type="number"
                min="1"
                step="1"
                value={stockQty}
                onChange={(e) => setStockQty(e.target.value)}
              />
            </div>
            <div className="mt-3 flex items-end justify-between gap-3">
              <div className="flex-1">
                <Input
                  label="Reason / Reference"
                  value={stockReason}
                  onChange={(e) => setStockReason(e.target.value)}
                />
              </div>
              <Button
                variant="outline"
                disabled={!stockWarehouseId || !stockQty || Number(stockQty) <= 0}
                loading={stockMutation.isPending}
                onClick={() => stockMutation.mutate()}
              >
                Post Stock Movement
              </Button>
            </div>
          </div>
        </Can>
      </div>
    </Modal>
  );
}
