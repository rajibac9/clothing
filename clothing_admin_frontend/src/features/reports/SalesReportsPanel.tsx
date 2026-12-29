import { useQuery } from "@tanstack/react-query";
import { Download, FileSpreadsheet } from "lucide-react";
import { useState } from "react";

import { branchesApi, warehousesApi } from "@/api/services/org";
import { brandsApi, categoriesApi } from "@/api/services/products";
import { downloadReportExport, salesReportsApi } from "@/api/services/reports";
import { Button } from "@/components/ui/Button";
import { Card, CardBody, CardHeader } from "@/components/ui/Card";
import { Select } from "@/components/ui/Field";
import { Tabs } from "@/components/ui/Tabs";
import { useToast } from "@/components/ui/ToastProvider";
import { PERMISSIONS } from "@/constants/permissions";
import { Can } from "@/permissions/Can";
import { friendlyErrorMessage } from "@/utils/apiError";
import { DEFAULT_PERIOD, PeriodFilter, periodToParams, type ReportPeriod } from "./shared/PeriodFilter";
import { ReportStatGrid, ReportTable } from "./shared/ReportViews";

const EXPORT_ENDPOINTS: Record<string, { path: string; filename: string }> = {
  "by-variant": { path: "/reports/sales/variants/", filename: "variant-sales-report" },
  "by-size": { path: "/reports/sales/by-size/", filename: "sales-by-size-report" },
  "by-color": { path: "/reports/sales/by-color/", filename: "sales-by-color-report" },
  "top-products": { path: "/reports/sales/products/top/", filename: "top-products-report" },
  "worst-products": { path: "/reports/sales/products/worst/", filename: "worst-products-report" },
  category: { path: "/reports/sales/categories/", filename: "sales-by-category" },
  brand: { path: "/reports/sales/brands/", filename: "sales-by-brand" },
};

export function SalesReportsPanel() {
  const { push } = useToast();
  const [period, setPeriod] = useState<ReportPeriod>(DEFAULT_PERIOD);
  const [sub, setSub] = useState("by-variant");
  const [branchId, setBranchId] = useState("");
  const [warehouseId, setWarehouseId] = useState("");
  const [categoryId, setCategoryId] = useState("");
  const [brandId, setBrandId] = useState("");
  const [sortBy, setSortBy] = useState("revenue");
  const [exporting, setExporting] = useState<"csv" | "pdf" | null>(null);

  const branchesQuery = useQuery({ queryKey: ["branches", "options"], queryFn: () => branchesApi.list({ page_size: 100 }) });
  const warehousesQuery = useQuery({ queryKey: ["warehouses", "options"], queryFn: () => warehousesApi.list({ page_size: 100 }) });
  const categoriesQuery = useQuery({ queryKey: ["categories", "options"], queryFn: () => categoriesApi.list({ page_size: 100 }) });
  const brandsQuery = useQuery({ queryKey: ["brands", "options"], queryFn: () => brandsApi.list({ page_size: 100 }) });

  const params = {
    ...periodToParams(period),
    ...(branchId ? { branch: branchId } : {}),
    ...(warehouseId ? { warehouse: warehouseId } : {}),
    ...(categoryId ? { category: categoryId } : {}),
    ...(brandId ? { brand: brandId } : {}),
    ...(sortBy ? { sort_by: sortBy } : {}),
  };

  const summary = useQuery({ queryKey: ["reports-sales-summary", params], queryFn: () => salesReportsApi.summary(params) });
  const byVariant = useQuery({ queryKey: ["reports-sales-variant", params], queryFn: () => salesReportsApi.byVariant(params), enabled: sub === "by-variant" });
  const bySize = useQuery({ queryKey: ["reports-sales-size", params], queryFn: () => salesReportsApi.bySize(params), enabled: sub === "by-size" });
  const byColor = useQuery({ queryKey: ["reports-sales-color", params], queryFn: () => salesReportsApi.byColor(params), enabled: sub === "by-color" });
  const topProducts = useQuery({ queryKey: ["reports-sales-top-products", params], queryFn: () => salesReportsApi.topProducts(params), enabled: sub === "top-products" });
  const worstProducts = useQuery({ queryKey: ["reports-sales-worst-products", params], queryFn: () => salesReportsApi.worstProducts(params), enabled: sub === "worst-products" });
  const byBranch = useQuery({ queryKey: ["reports-sales-branch", params], queryFn: () => salesReportsApi.byBranch(params), enabled: sub === "branch" });
  const byPaymentMethod = useQuery({ queryKey: ["reports-sales-payment", params], queryFn: () => salesReportsApi.byPaymentMethod(params), enabled: sub === "payment-method" });
  const byCashier = useQuery({ queryKey: ["reports-sales-cashier", params], queryFn: () => salesReportsApi.byCashier(params), enabled: sub === "cashier" });
  const byCategory = useQuery({ queryKey: ["reports-sales-category", params], queryFn: () => salesReportsApi.byCategory(params), enabled: sub === "category" });
  const byBrand = useQuery({ queryKey: ["reports-sales-brand", params], queryFn: () => salesReportsApi.byBrand(params), enabled: sub === "brand" });
  const byChannel = useQuery({ queryKey: ["reports-sales-channel", params], queryFn: () => salesReportsApi.byChannel(params), enabled: sub === "channel" });

  const exportMeta = EXPORT_ENDPOINTS[sub];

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
      <div className="flex flex-wrap items-center justify-between gap-3">
        <PeriodFilter value={period} onChange={setPeriod} />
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
          <div className="w-40">
            <Select
              aria-label="Sort"
              value={sortBy}
              onChange={(e) => setSortBy(e.target.value)}
              options={[
                { value: "revenue", label: "Sort: Net Sales" },
                { value: "units", label: "Sort: Units Sold" },
                { value: "profit", label: "Sort: Gross Profit" },
                { value: "margin", label: "Sort: Margin %" },
              ]}
            />
          </div>
        </div>
      </div>

      <Card>
        <CardHeader title="Sales Summary" />
        <CardBody>
          <ReportStatGrid data={summary.data} isLoading={summary.isLoading} error={summary.error} />
        </CardBody>
      </Card>

      <Tabs
        items={[
          { key: "by-variant", label: "By Variant (SKU)" },
          { key: "by-size", label: "Sales by Size" },
          { key: "by-color", label: "Sales by Color" },
          { key: "top-products", label: "Top Products" },
          { key: "worst-products", label: "Bottom Products" },
          { key: "category", label: "By Category" },
          { key: "brand", label: "By Brand" },
          { key: "branch", label: "By Branch" },
          { key: "channel", label: "By Channel" },
          { key: "payment-method", label: "By Payment Method" },
          { key: "cashier", label: "By Cashier" },
        ]}
        active={sub}
        onChange={setSub}
      />

      <Card>
        {exportMeta && (
          <CardHeader
            title="Report Data"
            action={
              <Can code={PERMISSIONS.reportsSales.export}>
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
          {sub === "by-variant" && (
            <ReportTable
              data={byVariant.data}
              isLoading={byVariant.isLoading}
              error={byVariant.error}
              emptyTitle="No variant sales recorded for this period"
            />
          )}
          {sub === "by-size" && (
            <ReportTable
              data={bySize.data}
              isLoading={bySize.isLoading}
              error={bySize.error}
              emptyTitle="No size-attributed sales or stock recorded yet"
            />
          )}
          {sub === "by-color" && (
            <ReportTable
              data={byColor.data}
              isLoading={byColor.isLoading}
              error={byColor.error}
              emptyTitle="No color-attributed sales or stock recorded yet"
            />
          )}
          {sub === "top-products" && <ReportTable data={topProducts.data} isLoading={topProducts.isLoading} error={topProducts.error} />}
          {sub === "worst-products" && <ReportTable data={worstProducts.data} isLoading={worstProducts.isLoading} error={worstProducts.error} />}
          {sub === "category" && <ReportTable data={byCategory.data} isLoading={byCategory.isLoading} error={byCategory.error} />}
          {sub === "brand" && <ReportTable data={byBrand.data} isLoading={byBrand.isLoading} error={byBrand.error} />}
          {sub === "branch" && <ReportTable data={byBranch.data} isLoading={byBranch.isLoading} error={byBranch.error} />}
          {sub === "channel" && (
            <div className="flex flex-col gap-6">
              {(["channels", "sources"] as const).map((which) => (
                <div key={which}>
                  <p className="mb-2 text-sm font-semibold text-slate-700">{which === "channels" ? "Website, chat and till" : "Each one by itself"}</p>
                  <ReportTable
                    data={byChannel.data?.[which].map((row) => ({ ordered_on: row.label, orders: row.orders, sales: row.sales, average_order: row.average_order, cancelled: row.cancelled }))}
                    isLoading={byChannel.isLoading}
                    error={byChannel.error}
                    emptyTitle="No orders in this period"
                  />
                </div>
              ))}
              <p className="text-xs text-slate-500">Sales are what customers were charged, delivery included. Cancelled orders are counted, but their money is not.</p>
            </div>
          )}
          {sub === "payment-method" && <ReportTable data={byPaymentMethod.data} isLoading={byPaymentMethod.isLoading} error={byPaymentMethod.error} />}
          {sub === "cashier" && <ReportTable data={byCashier.data} isLoading={byCashier.isLoading} error={byCashier.error} />}
        </CardBody>
      </Card>
    </div>
  );
}
