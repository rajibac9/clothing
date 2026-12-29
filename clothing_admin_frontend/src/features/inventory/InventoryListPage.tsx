import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { PackagePlus, Printer } from "lucide-react";
import { useState } from "react";
import { useNavigate } from "react-router-dom";

import { inventoryApi } from "@/api/services/inventory";
import { warehousesApi } from "@/api/services/org";
import { PageHeader } from "@/components/layout/PageHeader";
import { DataTable, type Column } from "@/components/tables/DataTable";
import { Alert } from "@/components/ui/Alert";
import { Badge } from "@/components/ui/Badge";
import { Button } from "@/components/ui/Button";
import { Input, Select } from "@/components/ui/Field";
import { Modal } from "@/components/ui/Modal";
import { SearchInput } from "@/components/ui/SearchInput";
import { useToast } from "@/components/ui/ToastProvider";
import { PERMISSIONS } from "@/constants/permissions";
import { BarcodeLabelPrintModal, type PrintableLabelTarget } from "@/features/products/BarcodeLabelPrintModal";
import { useListState } from "@/hooks/useListState";
import { useUrlState } from "@/hooks/useUrlState";
import { Can } from "@/permissions/Can";
import type { InventoryBalance } from "@/types/inventory";
import { friendlyErrorMessage } from "@/utils/apiError";
import { formatNumber } from "@/utils/format";

export function InventoryListPage() {
  const navigate = useNavigate();
  const list = useListState();
  const [warehouseId, setWarehouseId] = useUrlState("warehouse");
  const [sizeFilter, setSizeFilter] = useUrlState("size");
  const [colorFilter, setColorFilter] = useUrlState("color");
  const [low, setLow] = useUrlState("low");
  const lowStockOnly = low === "1";
  const [variants, setVariants] = useUrlState("variants");
  const variantsOnly = variants === "1";

  const [activeBalance, setActiveBalance] = useState<InventoryBalance | null>(null);
  const [printTarget, setPrintTarget] = useState<PrintableLabelTarget | null>(null);

  const { data: warehouses } = useQuery({
    queryKey: ["warehouses", "options"],
    queryFn: () => warehousesApi.list({ page_size: 100 }),
  });

  const params = {
    ...list.params,
    ...(warehouseId ? { warehouse: warehouseId } : {}),
    ...(sizeFilter ? { size: sizeFilter } : {}),
    ...(colorFilter ? { color: colorFilter } : {}),
    ...(lowStockOnly ? { low_stock: "true" } : {}),
    ...(variantsOnly ? { has_variant: "true" } : {}),
  };

  const { data, isLoading, isError, error } = useQuery({
    queryKey: ["inventory-balances", params],
    queryFn: () => inventoryApi.listBalances(params),
    placeholderData: (prev) => prev,
  });

  const columns: Column<InventoryBalance>[] = [
    {
      key: "product_name",
      header: "Product",
      render: (b) => (
        <div className="flex flex-col gap-1">
          <button
            type="button"
            onClick={() => navigate(`/app/products/${b.product_id}`)}
            className="text-left font-medium text-slate-900 hover:text-brand-600 hover:underline"
          >
            {b.product_name}
          </button>
          <div className="flex flex-wrap items-center gap-1.5">
            <span className="font-mono text-xs text-slate-500">{b.sku}</span>
            {b.barcode && <span className="font-mono text-[11px] text-slate-400">• {b.barcode}</span>}
            {(b.variant_attributes ?? []).map((attr) => (
              <span
                key={attr.attribute_code}
                title={attr.attribute_name}
                className="rounded bg-slate-100 px-1.5 text-xs text-slate-700"
              >
                {attr.option_value}
              </span>
            ))}
          </div>
        </div>
      ),
    },
    {
      key: "warehouse_name",
      header: "Warehouse",
      render: (b) => (
        <div>
          <p className="whitespace-nowrap text-slate-700">{b.warehouse_name}</p>
          {b.branch_name && <p className="whitespace-nowrap text-xs text-slate-500">{b.branch_name}</p>}
        </div>
      ),
    },
    {
      key: "on_hand_quantity",
      header: "On Hand", numeric: true,
      sortable: true,
      render: (b) => `${formatNumber(b.on_hand_quantity)} ${b.unit_code ?? ""}`,
    },
    { key: "reserved_quantity", header: "Reserved", numeric: true, render: (b) => formatNumber(b.reserved_quantity) },
    { key: "available_quantity", header: "Available", numeric: true, render: (b) => formatNumber(b.available_quantity) },
    {
      key: "reorder_level",
      header: "Reorder Level", numeric: true,
      sortable: true,
      render: (b) => formatNumber(b.reorder_level),
    },
    {
      key: "is_low_stock",
      header: "Status",
      render: (b) =>
        Number(b.on_hand_quantity) <= 0 ? (
          <Badge status="danger">Out of stock</Badge>
        ) : b.is_low_stock ? (
          <Badge status="warning">Low stock</Badge>
        ) : (
          <Badge status="success">In stock</Badge>
        ),
    },
    {
      key: "actions",
      header: "", className: "text-right",
      render: (b) => (
        <div className="flex items-center justify-end gap-0.5">
          <Button size="sm" variant="ghost" className="text-brand-600" onClick={() => setActiveBalance(b)}>
            Adjust
          </Button>
          <Button
            size="sm"
            variant="ghost"
            title="Print barcode labels" aria-label={`Print barcode labels of ${b.product_name}`}
            onClick={() =>
              setPrintTarget({
                variant_id: b.variant_id,
                product_id: b.product_id,
                label: b.product_name,
                sku: b.sku,
                barcode: b.barcode,
                on_hand_quantity: Number(b.on_hand_quantity),
                default_quantity: Math.max(1, Math.min(50, Math.round(Number(b.on_hand_quantity) || 1))),
              })
            }
          >
            <Printer className="h-3.5 w-3.5" />
          </Button>
        </div>
      ),
    },
  ];

  return (
    <div className="flex flex-col gap-4">
      <PageHeader
        title="Stock Levels"
        description="How many of each size and color, in every warehouse."
        action={
          <div className="flex items-center gap-2">
            <Can code={PERMISSIONS.inventoryTransfer.create}>
              <Button variant="outline" onClick={() => navigate("/app/inventory/transfers/new")}>
                Transfer Stock
              </Button>
            </Can>
            <Can code={PERMISSIONS.inventoryStock.receive}>
              <Button onClick={() => navigate("/app/inventory/receive")}>
                <PackagePlus className="h-4 w-4" /> Receive Stock
              </Button>
            </Can>
          </div>
        }
      />

      <DataTable
        columns={columns}
        rows={data?.results}
        rowKey={(b) => b.id}
        isLoading={isLoading}
        isError={isError}
        error={error}
        count={data?.count ?? 0}
        page={list.page}
        pageSize={list.pageSize}
        onPageChange={list.setPage}
        ordering={list.ordering}
        onSort={list.toggleOrdering}
        emptyTitle="No stock recorded yet"
        emptyDescription="Receive stock or bulk-generate product variants to start tracking inventory."
        toolbar={
          <div className="flex flex-wrap items-center gap-2.5">
            <SearchInput
              value={list.search}
              onChange={list.setSearch}
              placeholder="Search product, SKU, barcode..."
            />
            <Select
              placeholder="All Warehouses"
              value={warehouseId}
              onChange={(e) => setWarehouseId(e.target.value)}
              options={(warehouses?.results ?? []).map((w) => ({ value: w.id, label: w.name }))}
            />
            <input
              type="text"
              placeholder="Size" aria-label="Size"
              value={sizeFilter}
              onChange={(e) => setSizeFilter(e.target.value)}
              className="h-9 w-24 rounded-lg border border-slate-300 bg-surface px-2.5 text-sm placeholder:text-slate-400"
            />
            <input
              type="text"
              placeholder="Color" aria-label="Color"
              value={colorFilter}
              onChange={(e) => setColorFilter(e.target.value)}
              className="h-9 w-24 rounded-lg border border-slate-300 bg-surface px-2.5 text-sm placeholder:text-slate-400"
            />
            <label className="flex items-center gap-1.5 text-sm text-slate-600">
              <input
                type="checkbox"
                checked={variantsOnly}
                onChange={(e) => setVariants(e.target.checked ? "1" : "")}
              />
              With sizes only
            </label>
            <label className="flex items-center gap-1.5 text-sm text-slate-600">
              <input
                type="checkbox"
                checked={lowStockOnly}
                onChange={(e) => setLow(e.target.checked ? "1" : "")}
              />
              Running low
            </label>
          </div>
        }
      />

      {activeBalance && (
        <BalanceActionModal balance={activeBalance} onClose={() => setActiveBalance(null)} />
      )}

      {printTarget && (
        <BarcodeLabelPrintModal
          open={Boolean(printTarget)}
          onClose={() => setPrintTarget(null)}
          productId={printTarget.product_id}
          targets={[printTarget]}
        />
      )}
    </div>
  );
}

function BalanceActionModal({
  balance,
  onClose,
}: {
  balance: InventoryBalance;
  onClose: () => void;
}) {
  const { push } = useToast();
  const queryClient = useQueryClient();

  const [operation, setOperation] = useState<"receive" | "adjust_in" | "adjust_out" | "opening">("adjust_in");
  const [quantity, setQuantity] = useState("");
  const [reason, setReason] = useState("Manual stock adjustment");
  const [notes, setNotes] = useState("");

  const [reorderLevel, setReorderLevel] = useState(balance.reorder_level);
  const [reorderQty, setReorderQty] = useState(balance.reorder_quantity);

  const invalidate = () => {
    void queryClient.invalidateQueries({ queryKey: ["inventory-balances"] });
    void queryClient.invalidateQueries({ queryKey: ["product-matrix", balance.product_id] });
  };

  const stockMutation = useMutation({
    mutationFn: async () => {
      const payload = {
        warehouse_id: balance.warehouse_id,
        product_id: balance.product_id,
        variant_id: balance.variant_id ?? undefined,
        quantity,
        reason,
        notes,
      };
      if (operation === "receive") {
        await inventoryApi.receiveStock(payload);
      } else if (operation === "opening") {
        await inventoryApi.openingStock(payload);
      } else if (operation === "adjust_in") {
        await inventoryApi.adjustStock({ ...payload, direction: "in" });
      } else {
        await inventoryApi.adjustStock({ ...payload, direction: "out" });
      }
    },
    onSuccess: () => {
      invalidate();
      push({ variant: "success", title: "Stock movement recorded" });
      onClose();
    },
    onError: (err) =>
      push({ variant: "error", title: "Stock movement failed", description: friendlyErrorMessage(err) }),
  });

  const thresholdMutation = useMutation({
    mutationFn: () =>
      inventoryApi.updateBalanceSettings(balance.id, {
        reorder_level: reorderLevel,
        reorder_quantity: reorderQty,
      }),
    onSuccess: () => {
      invalidate();
      push({ variant: "success", title: "Low-stock threshold saved" });
      onClose();
    },
    onError: (err) =>
      push({ variant: "error", title: "Couldn't update threshold", description: friendlyErrorMessage(err) }),
  });

  return (
    <Modal
      open
      onClose={onClose}
      title={`${balance.product_name} — ${balance.warehouse_name}`}
      description={`SKU: ${balance.sku} • On Hand: ${formatNumber(balance.on_hand_quantity)} • Available: ${formatNumber(balance.available_quantity)}`}
      size="lg"
      footer={
        <Button variant="outline" onClick={onClose}>
          Close
        </Button>
      }
    >
      <div className="flex flex-col gap-5">
        {(stockMutation.isError || thresholdMutation.isError) && (
          <Alert variant="danger">
            {friendlyErrorMessage(stockMutation.error || thresholdMutation.error)}
          </Alert>
        )}

        {/* Stock Movement Section */}
        <div className="rounded-lg border border-slate-200 bg-slate-50/60 p-4">
          <h4 className="mb-3 text-sm font-semibold text-slate-900">Record Stock Movement</h4>
          <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
            <Select
              label="Movement Type"
              value={operation}
              onChange={(e) =>
                setOperation(e.target.value as "receive" | "adjust_in" | "adjust_out" | "opening")
              }
              options={[
                { value: "adjust_in", label: "Adjust Stock In (+)" },
                { value: "adjust_out", label: "Adjust Stock Out (-)" },
                { value: "receive", label: "Receive Stock (+)" },
                { value: "opening", label: "Set Opening Stock" },
              ]}
            />
            <Input
              label="Quantity"
              type="number"
              min="0.0001"
              step="1"
              value={quantity}
              onChange={(e) => setQuantity(e.target.value)}
            />
            <Input
              label="Reason"
              value={reason}
              onChange={(e) => setReason(e.target.value)}
            />
            <Input
              label="Notes (optional)"
              value={notes}
              onChange={(e) => setNotes(e.target.value)}
            />
          </div>
          <div className="mt-3 flex justify-end">
            <Button
              disabled={!quantity || Number(quantity) <= 0}
              loading={stockMutation.isPending}
              onClick={() => stockMutation.mutate()}
            >
              Post Stock Movement
            </Button>
          </div>
        </div>

        {/* Low-Stock Threshold Section */}
        <Can code={PERMISSIONS.inventorySettings.manage}>
          <div className="rounded-lg border border-slate-200 bg-surface p-4">
            <h4 className="mb-1 text-sm font-semibold text-slate-900">
              Variant Low-Stock Threshold ({balance.warehouse_name})
            </h4>
            <p className="mb-3 text-xs text-slate-500">
              Configure when this variant is flagged as Low Stock in inventory & retail reports.
            </p>
            <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
              <Input
                label="Reorder Level (Low-Stock Trigger)"
                type="number"
                min="0"
                step="1"
                value={reorderLevel}
                onChange={(e) => setReorderLevel(e.target.value)}
              />
              <Input
                label="Suggested Reorder Quantity"
                type="number"
                min="0"
                step="1"
                value={reorderQty}
                onChange={(e) => setReorderQty(e.target.value)}
              />
            </div>
            <div className="mt-3 flex justify-end">
              <Button
                variant="outline"
                loading={thresholdMutation.isPending}
                onClick={() => thresholdMutation.mutate()}
              >
                Save Threshold Settings
              </Button>
            </div>
          </div>
        </Can>
      </div>
    </Modal>
  );
}
