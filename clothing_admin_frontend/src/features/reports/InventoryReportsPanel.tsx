import { useQuery } from "@tanstack/react-query";
import { Download, FileSpreadsheet } from "lucide-react";
import { useState } from "react";

import { branchesApi, warehousesApi } from "@/api/services/org";
import { brandsApi, categoriesApi } from "@/api/services/products";
import { downloadReportExport, inventoryReportsApi } from "@/api/services/reports";
import type { Row } from "@/api/services/reports";
import { Alert } from "@/components/ui/Alert";
import { Button } from "@/components/ui/Button";
import { Card, CardBody, CardHeader } from "@/components/ui/Card";
import { EmptyState } from "@/components/ui/EmptyState";
import { Select } from "@/components/ui/Field";
import { Skeleton } from "@/components/ui/Skeleton";
import { Tabs } from "@/components/ui/Tabs";
import { useToast } from "@/components/ui/ToastProvider";
import { PERMISSIONS } from "@/constants/permissions";
import { Can } from "@/permissions/Can";
import { friendlyErrorMessage } from "@/utils/apiError";
import { ReportStatGrid, ReportTable } from "./shared/ReportViews";

const INV_EXPORT_ENDPOINTS: Record<string, { path: string; filename: string }> = {
  variants: { path: "/reports/inventory/variants/", filename: "variant-stock-report" },
  "slow-moving": { path: "/reports/inventory/slow-moving/", filename: "slow-moving-inventory-report" },
  "low-stock": { path: "/reports/inventory/low-stock/", filename: "low-stock-report" },
  "out-of-stock": { path: "/reports/inventory/out-of-stock/", filename: "out-of-stock-report" },
  movements: { path: "/reports/inventory/movements/", filename: "stock-movement-report" },
  aging: { path: "/reports/inventory/aging/", filename: "inventory-aging-report" },
};

export function InventoryReportsPanel() {
  const { push } = useToast();
  const [sub, setSub] = useState("variants");
  const [branchId, setBranchId] = useState("");
  const [warehouseId, setWarehouseId] = useState("");
  const [categoryId, setCategoryId] = useState("");
  const [brandId, setBrandId] = useState("");
  const [sizeFilter, setSizeFilter] = useState("");
  const [colorFilter, setColorFilter] = useState("");
  const [stockStatus, setStockStatus] = useState("");
  const [exporting, setExporting] = useState<"csv" | "pdf" | null>(null);

  const branchesQuery = useQuery({ queryKey: ["branches", "options"], queryFn: () => branchesApi.list({ page_size: 100 }) });
  const warehousesQuery = useQuery({ queryKey: ["warehouses", "options"], queryFn: () => warehousesApi.list({ page_size: 100 }) });
  const categoriesQuery = useQuery({ queryKey: ["categories", "options"], queryFn: () => categoriesApi.list({ page_size: 100 }) });
  const brandsQuery = useQuery({ queryKey: ["brands", "options"], queryFn: () => brandsApi.list({ page_size: 100 }) });

  const params = {
    ...(branchId ? { branch: branchId } : {}),
    ...(warehouseId ? { warehouse: warehouseId } : {}),
    ...(categoryId ? { category: categoryId } : {}),
    ...(brandId ? { brand: brandId } : {}),
    ...(sizeFilter ? { size: sizeFilter } : {}),
    ...(colorFilter ? { color: colorFilter } : {}),
    ...(stockStatus ? { stock_status: stockStatus } : {}),
  };

  const dashboard = useQuery({ queryKey: ["reports-inventory-dashboard", params], queryFn: () => inventoryReportsApi.dashboard(params) });
  const variants = useQuery({ queryKey: ["reports-inventory-variants", params], queryFn: () => inventoryReportsApi.variants(params), enabled: sub === "variants" });
  const slowMoving = useQuery({ queryKey: ["reports-inventory-slow-moving", params], queryFn: () => inventoryReportsApi.slowMoving(params), enabled: sub === "slow-moving" });
  const lowStock = useQuery({ queryKey: ["reports-inventory-low-stock", params], queryFn: () => inventoryReportsApi.lowStock(params), enabled: sub === "low-stock" });
  const outOfStock = useQuery({ queryKey: ["reports-inventory-out-of-stock", params], queryFn: () => inventoryReportsApi.outOfStock(params), enabled: sub === "out-of-stock" });
  const movements = useQuery({ queryKey: ["reports-inventory-movements", params], queryFn: () => inventoryReportsApi.movements(params), enabled: sub === "movements" });
  const turnover = useQuery({ queryKey: ["reports-inventory-turnover", params], queryFn: () => inventoryReportsApi.turnover(params), enabled: sub === "turnover" });
  const aging = useQuery({ queryKey: ["reports-inventory-aging", params], queryFn: () => inventoryReportsApi.aging(params), enabled: sub === "aging" });

  const exportMeta = INV_EXPORT_ENDPOINTS[sub];

  const handleExport = async (format: "csv" | "pdf") => {
    if (!exportMeta) return;
    setExporting(format);
    try {
      await downloadReportExport(exportMeta.path, params, format, exportMeta.filename);
      push({ variant: "success", title: `Exported ${exportMeta.filename}.${format}` });
    } catch (err) {
      push({ variant: "error", title: "Export failed", description: friendlyErrorMessage(err) });
    } finally {
      setExporting(null);
    }
  };

  return (
    <div className="flex flex-col gap-4">
      <div className="flex flex-wrap items-center gap-2">
        <div className="w-40">
          <Select
            placeholder="All Branches"
            value={branchId}
            onChange={(e) => setBranchId(e.target.value)}
            options={(branchesQuery.data?.results ?? []).map((b) => ({ value: b.id, label: b.name }))}
          />
        </div>
        <div className="w-40">
          <Select
            placeholder="All Warehouses"
            value={warehouseId}
            onChange={(e) => setWarehouseId(e.target.value)}
            options={(warehousesQuery.data?.results ?? []).map((w) => ({ value: w.id, label: w.name }))}
          />
        </div>
        <div className="w-40">
          <Select
            placeholder="All Categories"
            value={categoryId}
            onChange={(e) => setCategoryId(e.target.value)}
            options={(categoriesQuery.data?.results ?? []).map((c) => ({ value: c.id, label: c.name }))}
          />
        </div>
        <div className="w-40">
          <Select
            placeholder="All Brands"
            value={brandId}
            onChange={(e) => setBrandId(e.target.value)}
            options={(brandsQuery.data?.results ?? []).map((b) => ({ value: b.id, label: b.name }))}
          />
        </div>
        <input
          type="text"
          placeholder="Size (e.g. M, XL)"
          value={sizeFilter}
          onChange={(e) => setSizeFilter(e.target.value)}
          className="h-10 w-32 rounded-lg border border-slate-300 bg-surface px-2.5 text-xs"
        />
        <input
          type="text"
          placeholder="Color (e.g. Black)"
          value={colorFilter}
          onChange={(e) => setColorFilter(e.target.value)}
          className="h-10 w-32 rounded-lg border border-slate-300 bg-surface px-2.5 text-xs"
        />
        {sub === "variants" && (
          <div className="w-40">
            <Select
              placeholder="All Stock Statuses"
              value={stockStatus}
              onChange={(e) => setStockStatus(e.target.value)}
              options={[
                { value: "in_stock", label: "In Stock" },
                { value: "low_stock", label: "Low Stock" },
                { value: "out_of_stock", label: "Out of Stock" },
              ]}
            />
          </div>
        )}
      </div>

      <Card>
        <CardHeader title="Inventory Dashboard" />
        <CardBody>
          <ReportStatGrid data={dashboard.data} isLoading={dashboard.isLoading} error={dashboard.error} />
        </CardBody>
      </Card>

      <Tabs
        items={[
          { key: "variants", label: "Variant Stock Report" },
          { key: "slow-moving", label: "Slow-Moving / Dead Stock" },
          { key: "low-stock", label: "Low Stock" },
          { key: "out-of-stock", label: "Out of Stock" },
          { key: "aging", label: "Inventory Aging" },
          { key: "movements", label: "Stock Movements" },
          { key: "turnover", label: "Turnover" },
        ]}
        active={sub}
        onChange={setSub}
      />

      <Card>
        {exportMeta && (
          <CardHeader
            title="Report Data"
            action={
              <Can code={PERMISSIONS.reportsInventory.export}>
                <div className="flex items-center gap-2">
                  <Button
                    size="sm"
                    variant="outline"
                    loading={exporting === "csv"}
                    onClick={() => void handleExport("csv")}
                  >
                    <FileSpreadsheet className="h-3.5 w-3.5" /> Export CSV
                  </Button>
                  <Button
                    size="sm"
                    variant="outline"
                    loading={exporting === "pdf"}
                    onClick={() => void handleExport("pdf")}
                  >
                    <Download className="h-3.5 w-3.5" /> Export PDF
                  </Button>
                </div>
              </Can>
            }
          />
        )}
        <CardBody>
          {sub === "variants" && (
            <ReportTable
              data={variants.data}
              isLoading={variants.isLoading}
              error={variants.error}
              emptyTitle="No variant or product stock records match the selected filters"
            />
          )}
          {sub === "slow-moving" && (
            <ReportTable
              data={slowMoving.data}
              isLoading={slowMoving.isLoading}
              error={slowMoving.error}
              emptyTitle="No slow-moving stock to show"
            />
          )}
          {sub === "low-stock" && (
            <ReportTable
              data={lowStock.data}
              isLoading={lowStock.isLoading}
              error={lowStock.error}
              emptyTitle="Nothing is low on stock"
            />
          )}
          {sub === "out-of-stock" && (
            <ReportTable
              data={outOfStock.data}
              isLoading={outOfStock.isLoading}
              error={outOfStock.error}
              emptyTitle="Nothing is out of stock"
            />
          )}
          {sub === "movements" && (
            <ReportTable data={movements.data} isLoading={movements.isLoading} error={movements.error} />
          )}
          {sub === "turnover" && (
            <ReportStatGrid data={turnover.data} isLoading={turnover.isLoading} error={turnover.error} />
          )}
          {sub === "aging" && <AgingBuckets data={aging.data} isLoading={aging.isLoading} error={aging.error} />}
        </CardBody>
      </Card>
    </div>
  );
}

function AgingBuckets({
  data,
  isLoading,
  error,
}: {
  data: Record<string, Row[]> | undefined;
  isLoading: boolean;
  error?: unknown;
}) {
  if (isLoading) return <Skeleton className="h-40" />;
  if (error) return <Alert variant="danger">{friendlyErrorMessage(error)}</Alert>;
  if (!data) return null;
  const buckets = Object.entries(data).filter(([, rows]) => rows.length > 0);
  if (!buckets.length) return <EmptyState title="No aged inventory to show" />;

  return (
    <div className="flex flex-col gap-6">
      {buckets.map(([bucket, rows]) => (
        <div key={bucket}>
          <p className="mb-2 text-sm font-semibold text-slate-700">
            {bucket === "unknown" ? "Unknown Age" : `${bucket} days`} ({rows.length})
          </p>
          <ReportTable data={rows} isLoading={false} />
        </div>
      ))}
    </div>
  );
}
