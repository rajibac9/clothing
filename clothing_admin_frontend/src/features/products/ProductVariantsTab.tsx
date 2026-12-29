import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import {
  Barcode,
  Grid,
  List,
  Pencil,
  Plus,
  Power,
  Printer,
  Shirt,
  Trash2,
  X,
} from "lucide-react";
import { useEffect, useState } from "react";

import { inventoryApi } from "@/api/services/inventory";
import { warehousesApi } from "@/api/services/org";
import { productsApi, variantsApi } from "@/api/services/products";
import { Alert } from "@/components/ui/Alert";
import { Badge } from "@/components/ui/Badge";
import { Button } from "@/components/ui/Button";
import { Card, CardBody } from "@/components/ui/Card";
import { ConfirmDialog } from "@/components/ui/ConfirmDialog";
import { Input, Select } from "@/components/ui/Field";
import { EmptyState } from "@/components/ui/EmptyState";
import { Modal } from "@/components/ui/Modal";
import { MoreMenu } from "@/components/ui/MoreMenu";
import { Skeleton } from "@/components/ui/Skeleton";
import { StatusBadge } from "@/components/ui/StatusBadge";
import { useToast } from "@/components/ui/ToastProvider";
import { PERMISSIONS } from "@/constants/permissions";
import { Can } from "@/permissions/Can";
import { useCan } from "@/permissions/useCan";
import type { Product, ProductVariant, ProductVariantMatrix } from "@/types/products";
import { friendlyErrorMessage } from "@/utils/apiError";
import { cn } from "@/utils/cn";
import { formatMoney, formatNumber } from "@/utils/format";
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
  const { can, canAny } = useCan();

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
            ? `${res.updated_variants_count} new barcodes`
            : "Every size already has a barcode",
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
        detailParts.push(`${res.hard_deleted_count} gone for good`);
      }
      if (res.archived_count > 0) {
        detailParts.push(`${res.archived_count} kept in old orders`);
      }

      push({
        variant: "success",
        title:
          target.mode === "single"
            ? `Deleted ${target.variant.sku}`
            : `Deleted ${res.deleted_count}`,
        description: detailParts.length > 0 ? detailParts.join(" • ") : undefined,
      });
    },
    onError: (err) =>
      push({
        variant: "error",
        title: "Nothing was deleted",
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
      ? `Delete ${deleteTarget.variant.display_name}?`
      : deleteTarget?.mode === "selected"
        ? `Delete these ${deleteTarget.ids.length}?`
        : deleteTarget?.mode === "all"
          ? `Delete all ${deleteTarget.count} sizes of ${product.name}?`
          : "Delete variants?";

  const confirmDialogDescription =
    "Sizes that were never stocked or sold are gone for good. The others leave the shop but stay in your old orders and stock history. You can add the same size again later.";

  return (
    <div className="flex flex-col gap-4">
      {(variants.length > 0 || (warehousesQuery.data?.count ?? 0) > 1) && (
        <div className="flex flex-wrap items-center justify-between gap-3">
          <div className="flex flex-wrap items-center gap-2">
            {(warehousesQuery.data?.count ?? 0) > 1 && (
              <div className="w-52">
                <Select
                  aria-label="Warehouse"
                  placeholder="All warehouses"
                  value={warehouseId}
                  onChange={(e) => setWarehouseId(e.target.value)}
                  options={(warehousesQuery.data?.results ?? []).map((w) => ({ value: w.id, label: w.name }))}
                />
              </div>
            )}
            {has2DMatrix && (
              <div role="group" aria-label="How to show the sizes" className="inline-flex h-10 rounded-lg border border-slate-300 p-1">
                {(
                  [
                    ["matrix", "Grid", Grid],
                    ["table", "List", List],
                  ] as const
                ).map(([mode, label, Icon]) => (
                  <button
                    key={mode}
                    type="button"
                    aria-pressed={viewMode === mode}
                    onClick={() => setViewMode(mode)}
                    className={cn("flex items-center gap-1.5 rounded-md px-3 text-[13px] font-medium", viewMode === mode ? "bg-slate-200 text-slate-900" : "text-slate-500 hover:text-slate-900")}
                  >
                    <Icon aria-hidden className="h-3.5 w-3.5" /> {label}
                  </button>
                ))}
              </div>
            )}
          </div>
          {variants.length > 0 && (
            <div className="flex items-center gap-2">
              <Can code={PERMISSIONS.variant.create}>
                <Button variant="outline" onClick={() => setBulkOpen(true)}>
                  <Plus className="h-4 w-4" /> Add sizes or colors
                </Button>
              </Can>
              <MoreMenu
                actions={[
                  { label: "Print tags for all", icon: <Printer className="h-4 w-4" />, onClick: openPrintAll },
                  can(PERMISSIONS.variant.update) && {
                    label: "Give every size a barcode",
                    icon: <Barcode className="h-4 w-4" />,
                    disabled: generateBarcodesMutation.isPending,
                    onClick: () => generateBarcodesMutation.mutate(),
                  },
                  canAny([PERMISSIONS.variant.delete, PERMISSIONS.variant.archive]) && {
                    label: `Delete all ${variants.length} sizes`,
                    icon: <Trash2 className="h-4 w-4" />,
                    danger: true,
                    onClick: () => setDeleteTarget({ mode: "all", count: variants.length }),
                  },
                ]}
              />
            </div>
          )}
        </div>
      )}

      {/* Multi-Select Batch Action Bar */}
      {selectedIds.length > 0 && (
        <div className="flex flex-wrap items-center justify-between gap-3 rounded-lg border border-brand-200 bg-brand-50/70 px-4 py-2.5">
          <div className="flex items-center gap-2 text-sm font-medium text-brand-900">
            <span>{selectedIds.length} {selectedIds.length === 1 ? "size" : "sizes"} chosen</span>
          </div>
          <div className="flex flex-wrap items-center gap-2">
            <Button size="sm" variant="outline" onClick={openPrintSelected}>
              <Printer className="h-3.5 w-3.5" /> Print tags
            </Button>
            <Can code={[PERMISSIONS.variant.delete, PERMISSIONS.variant.archive]}>
              <Button
                size="sm"
                variant="danger"
                onClick={() => setDeleteTarget({ mode: "selected", ids: selectedIds })}
              >
                <Trash2 className="h-3.5 w-3.5" /> Delete
              </Button>
            </Can>
            <Button size="sm" variant="ghost" onClick={() => setSelectedIds([])}>
              <X className="h-3.5 w-3.5" /> Clear
            </Button>
          </div>
        </div>
      )}

      {variants.length === 0 ? (
        <Card>
          <EmptyState
            icon={Shirt}
            title="Which sizes and colors does it come in?"
            description="Pick them once. Every size gets its own SKU, barcode and stock count, and shoppers can choose it on the website."
            action={
              <Can code={PERMISSIONS.variant.create}>
                <Button onClick={() => setBulkOpen(true)}>
                  <Plus className="h-4 w-4" /> Add sizes and colors
                </Button>
              </Can>
            }
          />
        </Card>
      ) : viewMode === "matrix" && has2DMatrix ? (
        <SizeGrid matrix={matrix} onOpen={setEditingVariant} />
      ) : null}

      {/* Always show Variant Table when in Table mode OR when 1D/3D attributes */}
      {(viewMode === "table" || (!has2DMatrix && variants.length > 0)) && (
        <Card>
          <CardBody className="overflow-x-auto p-0">
            <table className="w-full text-left text-sm">
              <thead className="border-b border-slate-200 text-[13px] text-slate-500 [&_th]:font-medium">
                <tr>
                  <th className="w-10 px-4 py-3">
                    <input
                      type="checkbox"
                      aria-label="Choose all"
                      checked={allSelected}
                      onChange={toggleSelectAll}
                      className="h-4 w-4 rounded border-slate-300 text-brand-600 focus:ring-brand-500"
                    />
                  </th>
                  <th className="px-4 py-3">Size and color</th>
                  <th className="px-4 py-3">SKU</th>
                  <th className="px-4 py-3">Barcode</th>
                  <th className="px-4 py-3 text-right">Price</th>
                  <th className="px-4 py-3 text-right">In stock</th>
                  <th className="px-4 py-3 text-right">Free to sell</th>
                  <th className="px-4 py-3">Status</th>
                  <th className="px-4 py-3 text-right"><span className="sr-only">Actions</span></th>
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
                          aria-label={`Choose ${v.sku}`}
                          checked={isSelected}
                          onChange={() => toggleSelectOne(v.id)}
                          className="h-4 w-4 rounded border-slate-300 text-brand-600 focus:ring-brand-500"
                        />
                      </td>
                      <td className="px-4 py-3">
                        <span className="font-medium text-slate-900">{v.attributes.map((a) => a.option_value).join(" / ") || "One size"}</span>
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
                        <StatusBadge value={v.status} />
                      </td>
                      <td className="px-4 py-3">
                        <div className="flex items-center justify-end gap-1.5">
                          <Button size="sm" variant="outline" onClick={() => setEditingVariant(v)}>
                            <Pencil className="h-3.5 w-3.5" /> Change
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
                              className="text-danger-600 hover:bg-danger-50 hover:text-danger-700"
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
            ? "Delete it"
            : deleteTarget?.mode === "selected"
              ? `Delete ${deleteTarget.ids.length}`
              : "Delete all of them"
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

/** Every size against every color: how many there are, and where the gaps are. */
function SizeGrid({ matrix, onOpen }: { matrix: ProductVariantMatrix; onOpen: (variant: ProductVariant) => void }) {
  const [rows, cols] = [matrix.row_axis!, matrix.col_axis!];
  const cell = (row: string, col: string) => matrix.cells[`${row}:${col}`];
  const have = (v: ProductVariant | undefined) => Number(v?.on_hand_quantity ?? 0);
  // With one color its column is the total already.
  const many = cols.options.length > 1;
  const prices = new Set(matrix.variants.map((v) => Number(v.effective_selling_price)));

  return (
    <Card>
      <div className="overflow-x-auto">
        <table className="w-full text-sm">
          <caption className="sr-only">
            Stock by {rows.name} and {cols.name}. Choose a number to change its price, barcode or stock.
          </caption>
          <thead className="border-b border-slate-200 text-[13px] text-slate-500 [&_th]:font-medium">
            <tr>
              <th scope="col" className="px-5 py-3 text-left">
                {rows.name}
              </th>
              {cols.options.map((c) => (
                <th key={c.code} scope="col" className="min-w-28 px-2 py-3 text-center">
                  {c.value}
                </th>
              ))}
              {many && (
                <th scope="col" className="px-5 py-3 text-right">
                  Total
                </th>
              )}
            </tr>
          </thead>
          <tbody className="divide-y divide-slate-100">
            {rows.options.map((r) => (
              <tr key={r.code}>
                <th scope="row" className="px-5 py-2 text-left font-semibold whitespace-nowrap text-slate-900">
                  {r.value}
                </th>
                {cols.options.map((c) => {
                  const v = cell(r.code, c.code);
                  if (!v)
                    return (
                      <td key={c.code} className="p-1.5 text-center text-slate-300">
                        <span className="sr-only">Not made</span>
                        <span aria-hidden>·</span>
                      </td>
                    );
                  const note = v.status !== "active" ? "not sold" : v.is_out_of_stock ? "sold out" : v.is_low_stock ? "running low" : "";
                  return (
                    <td key={c.code} className="p-1.5">
                      <button
                        type="button"
                        onClick={() => onOpen(v)}
                        title={v.sku}
                        className={cn(
                          "flex min-h-15 w-full flex-col items-center justify-center rounded-lg border px-2 py-1.5 transition-colors",
                          v.status !== "active"
                            ? "border-dashed border-slate-300 text-slate-400 hover:border-slate-500"
                            : v.is_out_of_stock
                              ? "border-danger-200 bg-danger-50 text-danger-700 hover:border-danger-500"
                              : v.is_low_stock
                                ? "border-warning-200 bg-warning-50 text-warning-700 hover:border-warning-500"
                                : "border-slate-200 text-slate-900 hover:border-brand-500 hover:bg-brand-50",
                        )}
                      >
                        <span className="wide text-lg leading-tight font-semibold">{formatNumber(v.on_hand_quantity ?? "0")}</span>
                        {note && <span className="text-xs">{note}</span>}
                        {prices.size > 1 && <span className="text-xs text-slate-500">{formatMoney(v.effective_selling_price)}</span>}
                      </button>
                    </td>
                  );
                })}
                {many && <td className="px-5 py-2 text-right font-semibold text-slate-900">{formatNumber(String(cols.options.reduce((sum, c) => sum + have(cell(r.code, c.code)), 0)))}</td>}
              </tr>
            ))}
          </tbody>
          <tfoot className="border-t border-slate-200 text-slate-600">
            <tr>
              <th scope="row" className="px-5 py-3 text-left text-[13px] font-medium text-slate-500">
                Total
              </th>
              {cols.options.map((c) => (
                <td key={c.code} className="px-2 py-3 text-center font-medium">
                  {formatNumber(String(rows.options.reduce((sum, r) => sum + have(cell(r.code, c.code)), 0)))}
                </td>
              ))}
              {many && <td className="px-5 py-3 text-right font-semibold text-slate-900">{formatNumber(matrix.totals.total_on_hand)}</td>}
            </tr>
          </tfoot>
        </table>
      </div>
    </Card>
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
  const [stockReason, setStockReason] = useState("Changed on the product page");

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
      push({ variant: "success", title: "Saved" });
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
      push({ variant: "success", title: "Saved" });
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
      push({ variant: "success", title: "Stock changed" });
      onClose();
    },
    onError: (err) =>
      push({ variant: "error", title: "The stock was not changed", description: friendlyErrorMessage(err) }),
  });

  return (
    <Modal
      open
      onClose={onClose}
      title={variant.display_name}
      description={`${variant.sku} · ${formatNumber(variant.on_hand_quantity ?? "0")} in stock`}
      size="lg"
      footer={
        <div className="flex w-full flex-wrap items-center justify-between gap-2">
          <div className="flex items-center gap-2">
            <Can code={[PERMISSIONS.variant.delete, PERMISSIONS.variant.archive]}>
              <Button
                variant="danger"
                onClick={() => onRequestDelete(variant)}
              >
                <Trash2 className="h-4 w-4" /> Delete
              </Button>
            </Can>
            <Can code={PERMISSIONS.variant.activate}>
              <Button
                variant="outline"
                loading={toggleStatusMutation.isPending}
                onClick={() => toggleStatusMutation.mutate()}
              >
                <Power className="h-4 w-4" />
                {variant.status === "active" ? "Stop selling" : "Start selling"}
              </Button>
            </Can>
          </div>
          <div className="flex items-center gap-2">
            <Button variant="outline" onClick={onClose}>
              Cancel
            </Button>
            <Can code={PERMISSIONS.variant.update}>
              <Button loading={updateMutation.isPending} onClick={() => updateMutation.mutate()}>
                Save
              </Button>
            </Can>
          </div>
        </div>
      }
    >
      <div className="flex flex-col gap-5">
        <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
          <Input label="SKU" value={sku} onChange={(e) => setSku(e.target.value)} />
          <Input label="Barcode" value={barcode} onChange={(e) => setBarcode(e.target.value)} />
          <Input
            label="What you paid"
            type="number"
            step="0.01"
            value={costPrice}
            onChange={(e) => setCostPrice(e.target.value)}
          />
          <Input
            label="Selling price"
            type="number"
            step="0.01"
            value={sellingPrice}
            onChange={(e) => setSellingPrice(e.target.value)}
          />
        </div>

        {/* Warehouse Breakdown */}
        {variant.warehouses && variant.warehouses.length > 0 && (
          <div className="rounded-lg border border-slate-200 bg-slate-50 p-3">
            <p className="mb-2 text-xs font-semibold text-slate-500">
              Where it is
            </p>
            <div className="divide-y divide-slate-200 text-xs">
              {variant.warehouses.map((w) => (
                <div key={w.warehouse_id} className="flex items-center justify-between py-1.5">
                  <span className="font-medium text-slate-800">
                    {w.warehouse_name} {w.branch_name ? `(${w.branch_name})` : ""}
                  </span>
                  <div className="flex items-center gap-3 text-slate-600">
                    <span>In stock <strong>{formatNumber(w.on_hand_quantity)}</strong></span>
                    <span>Free <strong>{formatNumber(w.available_quantity)}</strong></span>
                    <span>Warn at <strong>{formatNumber(w.reorder_level)}</strong></span>
                  </div>
                </div>
              ))}
            </div>
          </div>
        )}

        {/* Quick Variant Stock Movement */}
        <Can code={PERMISSIONS.inventoryStock.receive}>
          <div className="rounded-lg border border-slate-200 bg-surface p-4">
            <h4 className="mb-3 flex items-center gap-1.5 text-sm font-semibold text-slate-900">
              Change the stock
            </h4>
            <div className="grid grid-cols-1 gap-3 sm:grid-cols-3">
              <Select
                label="Warehouse"
                value={stockWarehouseId}
                onChange={(e) => setStockWarehouseId(e.target.value)}
                options={warehouses.map((w) => ({ value: w.id, label: w.name }))}
              />
              <Select
                label="What happened"
                value={stockAction}
                onChange={(e) =>
                  setStockAction(e.target.value as "receive" | "adjust_in" | "adjust_out" | "opening")
                }
                options={[
                  { value: "receive", label: "New pieces came in" },
                  { value: "adjust_in", label: "Found more than counted" },
                  { value: "adjust_out", label: "Lost, damaged or given away" },
                  { value: "opening", label: "First count of this piece" },
                ]}
              />
              <Input
                label="How many"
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
                  label="Note"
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
                Change the stock
              </Button>
            </div>
          </div>
        </Can>
      </div>
    </Modal>
  );
}
