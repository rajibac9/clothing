import { useQuery } from "@tanstack/react-query";
import { useState } from "react";

import { inventoryReportsApi, type Row } from "@/api/services/reports";
import { BarList } from "@/components/charts/BarList";
import { Alert } from "@/components/ui/Alert";
import { Input, Select } from "@/components/ui/Field";
import { Figure, Figures } from "@/components/ui/Figures";
import { Skeleton } from "@/components/ui/Skeleton";
import { Tabs } from "@/components/ui/Tabs";
import { PERMISSIONS } from "@/constants/permissions";
import { friendlyErrorMessage } from "@/utils/apiError";
import { formatMoney, formatNumber } from "@/utils/format";
import { DEFAULT_PERIOD, FilterRow, PeriodFilter, periodToParams, type ReportPeriod } from "./shared/PeriodFilter";
import { ReportCard } from "./shared/ReportCard";
import { ReportTable, type ReportColumn } from "./shared/ReportTable";
import { OneReport, type ReportParams, type ReportView } from "./shared/ReportViews";
import { useReportFilters } from "./shared/useReportFilters";

const piece: ReportColumn = { key: "product_name", label: "Piece", kind: "piece" };
const sku: ReportColumn = { key: "sku", label: "SKU" };
const place: ReportColumn = { key: "warehouse_name", label: "Where" };

const MOVES: Record<string, string> = {
  opening: "First count",
  receipt: "Delivery",
  adjustment_in: "Added by hand",
  adjustment_out: "Taken out by hand",
  transfer_in: "Moved here",
  transfer_out: "Moved away",
  sale: "Sold",
  return_in: "Came back",
};
const STATUS: Record<string, string> = { in_stock: "In stock", low_stock: "Running low", out_of_stock: "None left" };

const VIEWS: Record<string, ReportView> = {
  all: {
    key: "stock-all",
    label: "Everything",
    title: "Everything in stock",
    load: inventoryReportsApi.variants,
    columns: [
      piece,
      sku,
      place,
      { key: "stock_status", label: "Now", words: STATUS },
      { key: "on_hand_quantity", label: "On the shelf", kind: "count" },
      { key: "reserved_quantity", label: "Promised", kind: "count", quiet: true },
      { key: "retail_value", label: "Would sell for", kind: "money" },
      { key: "inventory_value", label: "Cost you", kind: "money", bar: true },
    ],
    sort: "-inventory_value",
    empty: "No stock fits these choices",
    file: { path: "/reports/inventory/variants/", name: "stock" },
  },
  slow: {
    key: "stock-slow",
    label: "Not selling",
    title: "Not selling",
    description: "What is on the shelf, with what sold least in these days first.",
    load: async (params) => (await inventoryReportsApi.slowMoving(params)).sort((a, b) => Number(b.inventory_value) - Number(a.inventory_value)),
    columns: [
      piece,
      sku,
      place,
      { key: "units_sold_in_period", label: "Sold", kind: "count" },
      { key: "last_sold_at", label: "Last sold", kind: "date" },
      { key: "on_hand_quantity", label: "On the shelf", kind: "count" },
      { key: "inventory_value", label: "Cost you", kind: "money", bar: true },
    ],
    sort: "units_sold_in_period",
    empty: "Everything on the shelf is selling",
    file: { path: "/reports/inventory/slow-moving/", name: "not-selling" },
  },
  low: {
    key: "stock-low",
    label: "Running low",
    title: "Running low",
    load: inventoryReportsApi.lowStock,
    columns: [piece, sku, place, { key: "current_stock", label: "On the shelf", kind: "count" }, { key: "reorder_level", label: "Warn at", kind: "count" }, { key: "suggested_reorder", label: "Buy again", kind: "count", quiet: true }],
    sort: "current_stock",
    empty: "Nothing is running low",
    file: { path: "/reports/inventory/low-stock/", name: "running-low" },
  },
  out: {
    key: "stock-out",
    label: "None left",
    title: "None left",
    load: inventoryReportsApi.outOfStock,
    columns: [piece, sku, place, { key: "last_sold", label: "Last sold", kind: "date" }],
    sort: "-last_sold",
    empty: "Nothing has run out",
    file: { path: "/reports/inventory/out-of-stock/", name: "none-left" },
  },
  moves: {
    key: "stock-moves",
    label: "What moved",
    title: "What came in and went out",
    load: inventoryReportsApi.movements,
    columns: [
      piece,
      { key: "date", label: "Date", kind: "date" },
      { key: "movement_type", label: "What happened", words: MOVES },
      place,
      { key: "quantity_in", label: "In", kind: "count" },
      { key: "quantity_out", label: "Out", kind: "count" },
    ],
    sort: "-date",
    empty: "Nothing moved in these days",
    file: { path: "/reports/inventory/movements/", name: "stock-moves" },
  },
};

/** These two count what happened in some days; the others are how it is now. */
const WITH_DAYS = ["slow", "moves", "pace"];

export function InventoryReportsPanel() {
  const { params: chosen, fields } = useReportFilters();
  const [period, setPeriod] = useState<ReportPeriod>(DEFAULT_PERIOD);
  const [view, setView] = useState("all");
  const [size, setSize] = useState("");
  const [color, setColor] = useState("");
  const [status, setStatus] = useState("");

  const base: ReportParams = { ...chosen, ...(size ? { size } : {}), ...(color ? { color } : {}) };
  const params: ReportParams = { ...base, ...(view === "all" && status ? { stock_status: status } : {}), ...(WITH_DAYS.includes(view) ? periodToParams(period) : {}) };
  const { data, error } = useQuery({ queryKey: ["report", "stock-summary", base], queryFn: () => inventoryReportsApi.dashboard(base) });
  const n = (key: string) => Number(data?.[key] ?? 0);

  return (
    <div className="flex flex-col gap-5">
      <FilterRow>
        {fields}
        <Input label="Size" placeholder="Any size" value={size} onChange={(e) => setSize(e.target.value)} />
        <Input label="Color" placeholder="Any color" value={color} onChange={(e) => setColor(e.target.value)} />
        {view === "all" && <Select label="Show" placeholder="All of it" value={status} onChange={(e) => setStatus(e.target.value)} options={Object.entries(STATUS).map(([value, label]) => ({ value, label }))} />}
        {WITH_DAYS.includes(view) && <PeriodFilter value={period} onChange={setPeriod} />}
      </FilterRow>
      {error ? (
        <Alert variant="danger">{friendlyErrorMessage(error)}</Alert>
      ) : !data ? (
        <Skeleton className="h-24" />
      ) : (
        <Figures className="lg:grid-cols-4">
          <Figure label="Pieces on the shelf" value={formatNumber(n("total_units"))} note={`${formatNumber(n("total_products"))} products in ${formatNumber(n("total_skus"))} sizes and colors`} />
          <Figure label="They cost you" value={formatMoney(n("inventory_value"))} />
          <Figure label="Running low" value={formatNumber(n("low_stock_items"))} warn={n("low_stock_items") > 0} />
          <Figure label="None left" value={formatNumber(n("out_of_stock_items"))} warn={n("out_of_stock_items") > 0} />
        </Figures>
      )}

      <div className="flex flex-col gap-3">
        <Tabs inner items={[...Object.entries(VIEWS).map(([key, v]) => ({ key, label: v.label })), { key: "age", label: "How long here" }, { key: "pace", label: "How fast it sells" }]} active={view} onChange={setView} />
        {VIEWS[view] && <OneReport key={view} view={VIEWS[view]} params={params} permission={PERMISSIONS.reportsInventory.export} />}
        {view === "age" && <Ages params={params} />}
        {view === "pace" && <Pace params={params} />}
      </div>
    </div>
  );
}

const AGE_WORDS: Record<string, string> = { "0-30": "Up to 30 days", "31-60": "31 to 60 days", "61-90": "61 to 90 days", "91-180": "3 to 6 months", "180+": "More than 6 months", unknown: "Not known" };

function Ages({ params }: { params: ReportParams }) {
  const { data, error } = useQuery({ queryKey: ["report", "stock-ages", params], queryFn: () => inventoryReportsApi.aging(params) });
  const rows: Row[] | undefined = data && Object.values(data).flat();
  const bars = Object.entries(data ?? {})
    .filter(([, list]) => list.length)
    .map(([key, list]) => ({ key, label: AGE_WORDS[key] ?? key, value: list.reduce((sum, r) => sum + Number(r.inventory_value ?? 0), 0), note: `${formatNumber(list.reduce((sum, r) => sum + Number(r.quantity ?? 0), 0))} pieces` }));

  return (
    <ReportCard
      title="How long it has been here"
      description="Counted from the last time some came in. Old stock is money standing still."
      file={rows?.length ? { path: "/reports/inventory/aging/", name: "stock-age", params, permission: PERMISSIONS.reportsInventory.export } : undefined}
    >
      {bars.length > 0 && (
        <div className="mb-6 max-w-xl">
          <BarList bars={bars} format={formatMoney} />
        </div>
      )}
      <ReportTable
        rows={rows}
        error={error}
        columns={[piece, sku, place, { key: "last_sold_at", label: "Last sold", kind: "date" }, { key: "quantity", label: "On the shelf", kind: "count" }, { key: "inventory_value", label: "Cost you", kind: "money" }, { key: "age_days", label: "Here for", kind: "days" }]}
        sort="-age_days"
        empty="No stock on the shelf"
      />
    </ReportCard>
  );
}

function Pace({ params }: { params: ReportParams }) {
  const { data, error } = useQuery({ queryKey: ["report", "stock-pace", params], queryFn: () => inventoryReportsApi.turnover(params) });
  if (error) return <Alert variant="danger">{friendlyErrorMessage(error)}</Alert>;
  if (!data) return <Skeleton className="h-24" />;
  const share = Number(data.turnover_ratio ?? 0) * 100;
  return (
    <Figures className="sm:grid-cols-3">
      <Figure label="Sold pieces cost you" value={formatMoney(Number(data.cost_of_goods_sold ?? 0))} />
      <Figure label="Stock now cost you" value={formatMoney(Number(data.average_inventory_value ?? 0))} />
      <Figure label="Sold in these days" value={`${share > 0 && share < 0.1 ? "less than 0.1" : formatNumber(Math.round(share * 10) / 10)}%`} note="Of the stock you hold now, by cost" />
    </Figures>
  );
}
