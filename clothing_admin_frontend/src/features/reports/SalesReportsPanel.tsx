import { useQuery } from "@tanstack/react-query";
import { useState } from "react";

import { salesReportsApi } from "@/api/services/reports";
import { Alert } from "@/components/ui/Alert";
import { Card, CardBody, CardHeader } from "@/components/ui/Card";
import { Figure, Figures } from "@/components/ui/Figures";
import { Skeleton } from "@/components/ui/Skeleton";
import { SumRow } from "@/components/ui/SumRow";
import { PERMISSIONS } from "@/constants/permissions";
import { friendlyErrorMessage } from "@/utils/apiError";
import { formatMoney, formatNumber } from "@/utils/format";
import { DEFAULT_PERIOD, FilterRow, PeriodFilter, periodToParams, type ReportPeriod } from "./shared/PeriodFilter";
import type { ReportColumn } from "./shared/ReportTable";
import { figureText } from "./shared/ReportTable";
import { ReportViews, type ReportView } from "./shared/ReportViews";
import { useReportFilters } from "./shared/useReportFilters";

const earned: ReportColumn[] = [
  { key: "units_sold", label: "Sold", kind: "count" },
  { key: "return_units", label: "Came back", kind: "count", quiet: true },
  { key: "discount", label: "Discount", kind: "money", quiet: true },
  { key: "net_sales", label: "Net sales", kind: "money", bar: true },
  { key: "gross_profit", label: "Profit", kind: "money" },
  { key: "margin_percent", label: "Margin", kind: "percent" },
];
const grouped: ReportColumn[] = [
  { key: "units_sold", label: "Sold", kind: "count" },
  { key: "sales", label: "Net sales", kind: "money", bar: true },
  { key: "profit", label: "Profit", kind: "money" },
  { key: "margin_percent", label: "Margin", kind: "percent" },
];
const nothing = "Nothing was sold in these days";

const VIEWS: ReportView[] = [
  { key: "products", label: "Products", title: "Each product", load: salesReportsApi.products, columns: [{ key: "product_name", label: "Product" }, ...earned], sort: "-net_sales", empty: nothing, file: { path: "/reports/sales/products/", name: "sales-by-product" } },
  {
    key: "pieces",
    label: "Sizes and colors of each",
    title: "Each size and color",
    load: salesReportsApi.byVariant,
    columns: [{ key: "product_name", label: "Piece", kind: "piece" }, { key: "sku", label: "SKU" }, ...earned, { key: "stock", label: "Left", kind: "count" }],
    sort: "-net_sales",
    empty: nothing,
    file: { path: "/reports/sales/variants/", name: "sales-by-piece" },
  },
  { key: "size", label: "Sizes", title: "Which sizes sell", load: salesReportsApi.bySize, columns: [{ key: "option_label", label: "Size" }, ...earned, { key: "current_stock", label: "Left", kind: "count" }], sort: "-net_sales", empty: nothing, file: { path: "/reports/sales/by-size/", name: "sales-by-size" } },
  { key: "color", label: "Colors", title: "Which colors sell", load: salesReportsApi.byColor, columns: [{ key: "option_label", label: "Color" }, ...earned, { key: "current_stock", label: "Left", kind: "count" }], sort: "-net_sales", empty: nothing, file: { path: "/reports/sales/by-color/", name: "sales-by-color" } },
  { key: "category", label: "Categories", title: "Each category", load: salesReportsApi.byCategory, columns: [{ key: "category_name", label: "Category" }, ...grouped], sort: "-sales", empty: nothing, file: { path: "/reports/sales/categories/", name: "sales-by-category" } },
  { key: "brand", label: "Brands", title: "Each brand", load: salesReportsApi.byBrand, columns: [{ key: "brand_name", label: "Brand" }, ...grouped], sort: "-sales", empty: "Nothing with a brand was sold in these days", file: { path: "/reports/sales/brands/", name: "sales-by-brand" } },
  {
    key: "channel",
    label: "Where ordered",
    title: "Where they ordered",
    description: "What customers were charged, delivery included. Cancelled orders are counted, their money is not.",
    load: async (params) => (await salesReportsApi.byChannel(params)).sources,
    columns: [
      { key: "label", label: "Place" },
      { key: "orders", label: "Orders", kind: "count" },
      { key: "cancelled", label: "Cancelled", kind: "count", quiet: true },
      { key: "average_order", label: "Average order", kind: "money" },
      { key: "sales", label: "Charged", kind: "money", bar: true },
    ],
    sort: "-sales",
    empty: "No orders in these days",
  },
  { key: "payment", label: "How paid", title: "How they paid", load: salesReportsApi.byPaymentMethod, columns: [{ key: "payment_method_name", label: "Way to pay" }, { key: "transactions", label: "Payments", kind: "count" }, { key: "amount", label: "Received", kind: "money", bar: true }], sort: "-amount", empty: "No payments in these days" },
  {
    key: "cashier",
    label: "Who sold",
    title: "Who made the sale",
    load: salesReportsApi.byCashier,
    columns: [
      { key: "cashier_email", label: "Person" },
      { key: "orders", label: "Orders", kind: "count" },
      { key: "average_order", label: "Average order", kind: "money" },
      { key: "returns", label: "Refunded", kind: "money", quiet: true },
      { key: "sales", label: "Charged", kind: "money", bar: true },
    ],
    sort: "-sales",
    empty: nothing,
  },
  {
    key: "branch",
    label: "Branches",
    title: "Each branch",
    load: salesReportsApi.byBranch,
    columns: [
      { key: "branch_name", label: "Branch" },
      { key: "orders", label: "Orders", kind: "count" },
      { key: "average_order_value", label: "Average order", kind: "money" },
      { key: "returns", label: "Refunded", kind: "money", quiet: true },
      { key: "profit", label: "Profit", kind: "money" },
      { key: "sales", label: "Charged", kind: "money", bar: true },
    ],
    sort: "-sales",
    empty: nothing,
  },
];

export function SalesReportsPanel() {
  const [period, setPeriod] = useState<ReportPeriod>(DEFAULT_PERIOD);
  const { params: chosen, fields } = useReportFilters();
  const params = { ...periodToParams(period), ...chosen };

  return (
    <div className="flex flex-col gap-5">
      <FilterRow>
        <PeriodFilter value={period} onChange={setPeriod} />
        {fields}
      </FilterRow>
      <SalesInShort params={params} />
      <ReportViews views={VIEWS} params={params} permission={PERMISSIONS.reportsSales.export} />
    </div>
  );
}

function SalesInShort({ params }: { params: Record<string, string | undefined> }) {
  const { data, error } = useQuery({ queryKey: ["report", "sales-summary", params], queryFn: () => salesReportsApi.summary(params) });
  if (error) return <Alert variant="danger">{friendlyErrorMessage(error)}</Alert>;
  if (!data) return <Skeleton className="h-24" />;
  const n = (key: string) => Number(data[key] ?? 0);
  const minus = (key: string) => (n(key) ? `- ${formatMoney(n(key))}` : formatMoney(0));

  return (
    <>
      <Figures className="lg:grid-cols-4">
        <Figure label="Net sales" value={formatMoney(n("net_sales"))} note="After discounts and returns" />
        <Figure label="Profit" value={formatMoney(n("gross_profit"))} note={n("net_sales") ? `${figureText("percent", data.margin_percent)} of net sales` : undefined} />
        <Figure label="Orders" value={formatNumber(n("total_orders"))} note={n("total_orders") ? `${formatMoney(n("average_order_value"))} on average` : undefined} />
        <Figure label="Pieces sold" value={formatNumber(n("items_sold"))} note={n("total_orders") ? `${formatNumber(Math.round(n("units_per_order") * 10) / 10)} in an order` : undefined} />
      </Figures>
      {n("total_orders") > 0 && (
        <Card>
          <CardHeader title="How it adds up" />
          <CardBody className="grid gap-x-12 gap-y-6 md:grid-cols-2">
            <div className="flex flex-col gap-2.5">
              <SumRow label="Gross sales, at full price" value={formatMoney(n("gross_sales"))} />
              <SumRow label="Discounts" value={minus("discounts")} />
              <SumRow label="Returns" value={minus("returns")} />
              <SumRow label="What the pieces cost you" value={minus("cost_of_goods_sold")} />
              <SumRow label="Profit" value={formatMoney(n("gross_profit"))} total />
            </div>
            <div className="flex flex-col gap-2.5">
              <SumRow label="Net sales" value={formatMoney(n("net_sales"))} />
              <SumRow label="Delivery and other charges" value={formatMoney(n("other_charges"))} />
              {n("tax") > 0 && <SumRow label="Tax added on top" value={formatMoney(n("tax"))} />}
              <SumRow label="Charged to customers" value={formatMoney(n("final_sales"))} total />
            </div>
          </CardBody>
        </Card>
      )}
    </>
  );
}
