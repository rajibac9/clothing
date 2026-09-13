import { useQuery } from "@tanstack/react-query";
import { useState } from "react";
import { useNavigate } from "react-router-dom";
import { PackagePlus } from "lucide-react";

import { inventoryApi } from "@/api/services/inventory";
import { warehousesApi } from "@/api/services/org";
import { Badge } from "@/components/ui/Badge";
import { Button } from "@/components/ui/Button";
import { DataTable, type Column } from "@/components/tables/DataTable";
import { PageHeader } from "@/components/layout/PageHeader";
import { SearchInput } from "@/components/ui/SearchInput";
import { Select } from "@/components/ui/Field";
import { Can } from "@/permissions/Can";
import { PERMISSIONS } from "@/constants/permissions";
import { useListState } from "@/hooks/useListState";
import type { InventoryBalance } from "@/types/inventory";
import { formatNumber } from "@/utils/format";

export function InventoryListPage() {
  const navigate = useNavigate();
  const list = useListState();
  const [warehouseId, setWarehouseId] = useState("");
  const [lowStockOnly, setLowStockOnly] = useState(false);

  const { data: warehouses } = useQuery({
    queryKey: ["warehouses", "options"],
    queryFn: () => warehousesApi.list({ page_size: 100 }),
  });

  const params = { ...list.params, ...(warehouseId ? { warehouse: warehouseId } : {}), ...(lowStockOnly ? { low_stock: "true" } : {}) };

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
        <div>
          <p className="font-medium text-slate-900">{b.product_name}</p>
          <p className="text-xs text-slate-500">{b.sku}</p>
        </div>
      ),
    },
    { key: "warehouse_name", header: "Warehouse", render: (b) => b.warehouse_name },
    { key: "on_hand_quantity", header: "On Hand", sortable: true, render: (b) => `${formatNumber(b.on_hand_quantity)} ${b.unit_code ?? ""}` },
    { key: "reserved_quantity", header: "Reserved", render: (b) => formatNumber(b.reserved_quantity) },
    { key: "available_quantity", header: "Available", render: (b) => formatNumber(b.available_quantity) },
    {
      key: "is_low_stock",
      header: "Status",
      render: (b) =>
        b.is_low_stock ? <Badge status="warning">Low stock</Badge> : <Badge status="success">In stock</Badge>,
    },
  ];

  return (
    <div className="flex flex-col gap-4">
      <PageHeader
        title="Inventory"
        description="Stock on hand across every warehouse."
        action={
          <Can code={PERMISSIONS.inventoryStock.receive}>
            <Button onClick={() => navigate("/app/inventory/receive")}>
              <PackagePlus className="h-4 w-4" /> Receive Stock
            </Button>
          </Can>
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
        emptyDescription="Receive or adjust stock to start tracking inventory."
        toolbar={
          <div className="flex flex-wrap items-center gap-3">
            <SearchInput value={list.search} onChange={list.setSearch} placeholder="Search by product, SKU..." />
            <Select
              placeholder="All Warehouses"
              value={warehouseId}
              onChange={(e) => setWarehouseId(e.target.value)}
              options={(warehouses?.results ?? []).map((w) => ({ value: w.id, label: w.name }))}
            />
            <label className="flex items-center gap-1.5 text-sm text-slate-600">
              <input type="checkbox" checked={lowStockOnly} onChange={(e) => setLowStockOnly(e.target.checked)} />
              Low stock only
            </label>
          </div>
        }
      />
    </div>
  );
}
