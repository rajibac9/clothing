import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { PackagePlus, Printer } from "lucide-react";
import { useState } from "react";
import { useNavigate } from "react-router-dom";

import { inventoryApi } from "@/api/services/inventory";
import { warehousesApi } from "@/api/services/org";
import { PageHeader } from "@/components/layout/PageHeader";
import { plainDecimal } from "@/components/patterns/PieceLines";
import { PieceName } from "@/components/patterns/PieceName";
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
import { useCan } from "@/permissions/useCan";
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
        <button type="button" onClick={() => navigate(`/app/products/${b.product_id}`)} className="group text-left [&_p:first-child]:group-hover:underline">
          <PieceName name={b.product_base_name ?? b.product_name} options={b.options} sku={b.sku} image={b.image_url} />
        </button>
      ),
    },
    {
      key: "warehouse_name",
      header: "Where",
      render: (b) => <span className="whitespace-nowrap">{b.warehouse_name}</span>,
    },
    {
      key: "on_hand_quantity",
      header: "On the shelf", numeric: true,
      sortable: true,
      render: (b) => formatNumber(b.on_hand_quantity),
    },
    { key: "reserved_quantity", header: "Promised", numeric: true, render: (b) => (Number(b.reserved_quantity) ? formatNumber(b.reserved_quantity) : <span className="text-slate-400">0</span>) },
    { key: "available_quantity", header: "Can be sold", numeric: true, render: (b) => <span className="font-semibold text-slate-900">{formatNumber(b.available_quantity)}</span> },
    {
      key: "is_low_stock",
      header: "",
      // Enough of it needs no words. Only what is running out does.
      render: (b) =>
        Number(b.on_hand_quantity) <= 0 ? <Badge status="danger">None left</Badge> : Number(b.available_quantity) <= 0 ? <Badge status="warning">All promised</Badge> : b.is_low_stock ? <Badge status="warning">Running low</Badge> : null,
    },
    {
      key: "actions",
      header: "", className: "text-right",
      render: (b) => (
        <div className="flex items-center justify-end gap-0.5">
          <Button size="sm" variant="ghost" onClick={() => setActiveBalance(b)}>
            Change
          </Button>
          <Button
            size="sm"
            variant="ghost"
            title="Print price tags" aria-label={`Print price tags of ${b.product_name}`}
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
        title="Stock"
        description="How many of each size and color, in every warehouse."
        action={
          <div className="flex items-center gap-2">
            <Can code={PERMISSIONS.inventoryTransfer.create}>
              <Button variant="outline" onClick={() => navigate("/app/inventory/transfers/new")}>
                Move stock
              </Button>
            </Can>
            <Can code={PERMISSIONS.inventoryStock.receive}>
              <Button onClick={() => navigate("/app/inventory/receive")}>
                <PackagePlus className="h-4 w-4" /> Receive stock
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
        emptyDescription="Add a product with its sizes, then receive the pieces you have. They are counted from there."
        toolbar={
          <div className="flex flex-wrap items-center gap-2.5">
            <SearchInput
              value={list.search}
              onChange={list.setSearch}
              placeholder="Search product, SKU, barcode..."
            />
            <Select
              placeholder="Every warehouse"
              value={warehouseId}
              onChange={(e) => setWarehouseId(e.target.value)}
              options={(warehouses?.results ?? []).map((w) => ({ value: w.id, label: w.name }))}
            />
            <input
              type="text"
              placeholder="Size" aria-label="Size"
              value={sizeFilter}
              onChange={(e) => setSizeFilter(e.target.value)}
              className="h-10 w-24 px-3"
            />
            <input
              type="text"
              placeholder="Color" aria-label="Color"
              value={colorFilter}
              onChange={(e) => setColorFilter(e.target.value)}
              className="h-10 w-24 px-3"
            />
            <label className="flex items-center gap-2 text-sm text-slate-600">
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
        <ChangeStockModal balance={activeBalance} onClose={() => setActiveBalance(null)} />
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

function ChangeStockModal({
  balance,
  onClose,
}: {
  balance: InventoryBalance;
  onClose: () => void;
}) {
  const { push } = useToast();
  const queryClient = useQueryClient();

  const { can } = useCan();
  const [how, setHow] = useState<How>("receive");
  const [quantity, setQuantity] = useState("");
  const [reason, setReason] = useState("");
  const [reorderLevel, setReorderLevel] = useState(plainDecimal(balance.reorder_level) || "0");
  const [reorderQty, setReorderQty] = useState(plainDecimal(balance.reorder_quantity) || "0");

  const here = Number(balance.on_hand_quantity);
  const typed = Number(quantity);
  // What the shelf holds is counted; what changes is worked out from it.
  const by = how === "counted" ? typed - here : how === "remove" ? -typed : typed;
  const after = here + by;
  const valid = quantity !== "" && (how === "counted" ? typed >= 0 && by !== 0 : typed > 0);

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
        quantity: String(Math.abs(by)),
        reason: reason || HOW[how].reason,
      };
      if (how === "receive") await inventoryApi.receiveStock(payload);
      else await inventoryApi.adjustStock({ ...payload, direction: by > 0 ? "in" : "out" });
    },
    onSuccess: () => {
      invalidate();
      push({ variant: "success", title: "Stock changed", description: `${formatNumber(after)} now.` });
      onClose();
    },
    onError: (err) =>
      push({ variant: "error", title: "The stock did not change", description: friendlyErrorMessage(err) }),
  });

  const thresholdMutation = useMutation({
    mutationFn: () =>
      inventoryApi.updateBalanceSettings(balance.id, {
        reorder_level: reorderLevel,
        reorder_quantity: reorderQty,
      }),
    onSuccess: () => {
      invalidate();
      push({ variant: "success", title: "Saved" });
      onClose();
    },
    onError: (err) =>
      push({ variant: "error", title: "Not saved", description: friendlyErrorMessage(err) }),
  });

  return (
    <Modal open onClose={onClose} title="Change the stock" size="lg">
      <div className="flex flex-col gap-6">
        {(stockMutation.isError || thresholdMutation.isError) && (
          <Alert variant="danger">{friendlyErrorMessage(stockMutation.error || thresholdMutation.error)}</Alert>
        )}

        <div className="flex items-center justify-between gap-4">
          <PieceName name={balance.product_base_name ?? balance.product_name} options={balance.options} sku={balance.sku} image={balance.image_url} />
          <div className="text-right">
            <p className="text-[13px] text-slate-500">{balance.warehouse_name}</p>
            <p className="wide text-2xl leading-tight font-semibold text-slate-900">
              {formatNumber(here)}
              {valid && <span className={by > 0 ? "text-success-700" : "text-danger-600"}> → {formatNumber(after)}</span>}
            </p>
          </div>
        </div>

        <form
          className="flex flex-col gap-4"
          onSubmit={(e) => {
            e.preventDefault();
            if (valid) stockMutation.mutate();
          }}
        >
          <div role="radiogroup" aria-label="What happened" className="grid gap-2 sm:grid-cols-3">
            {(Object.keys(HOW) as How[]).map((key) => (
              <label key={key} className="flex cursor-pointer flex-col rounded-lg border border-slate-300 px-3 py-2.5 transition-colors has-checked:border-brand-600 has-checked:bg-brand-50 has-focus-visible:outline-2 has-focus-visible:outline-brand-500">
                <input type="radio" name="how" className="sr-only" checked={how === key} onChange={() => setHow(key)} />
                <span className="text-sm font-medium text-slate-900">{HOW[key].label}</span>
                <span className="text-[13px] text-slate-500">{HOW[key].note}</span>
              </label>
            ))}
          </div>
          <div className="grid grid-cols-1 gap-4 sm:grid-cols-[9rem_1fr_auto] sm:items-end">
            <Input label={HOW[how].field} type="number" min="0" step="1" autoFocus value={quantity} onChange={(e) => setQuantity(e.target.value)} />
            <Input label="Why" placeholder={HOW[how].reason} value={reason} onChange={(e) => setReason(e.target.value)} />
            <Button type="submit" disabled={!valid} loading={stockMutation.isPending}>
              Change the stock
            </Button>
          </div>
        </form>

        {can(PERMISSIONS.inventorySettings.manage) && (
          <form
            className="flex flex-col gap-3 border-t border-slate-200 pt-5"
            onSubmit={(e) => {
              e.preventDefault();
              thresholdMutation.mutate();
            }}
          >
            <div>
              <h3 className="text-sm font-semibold text-slate-900">Tell me when it runs low</h3>
              <p className="text-[13px] text-slate-500">You get a notice when this many are left.</p>
            </div>
            <div className="grid grid-cols-2 gap-4 sm:grid-cols-[9rem_1fr_auto] sm:items-end">
              <Input label="Warn me at" type="number" min="0" step="1" value={reorderLevel} onChange={(e) => setReorderLevel(e.target.value)} />
              <Input label="Then buy about" type="number" min="0" step="1" value={reorderQty} onChange={(e) => setReorderQty(e.target.value)} />
              <Button type="submit" variant="outline" loading={thresholdMutation.isPending}>
                Save
              </Button>
            </div>
          </form>
        )}
      </div>
    </Modal>
  );
}

type How = "receive" | "remove" | "counted";
const HOW: Record<How, { label: string; note: string; field: string; reason: string }> = {
  receive: { label: "More came in", note: "Add to what is there", field: "How many came", reason: "New pieces came in" },
  remove: { label: "Some are gone", note: "Damaged, lost, given away", field: "How many are gone", reason: "Damaged or lost" },
  counted: { label: "I counted them", note: "Set the right number", field: "How many are there", reason: "Counted again" },
};
