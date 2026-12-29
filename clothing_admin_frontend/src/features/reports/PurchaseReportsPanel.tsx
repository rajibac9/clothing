import { useQuery } from "@tanstack/react-query";
import { useState } from "react";

import { purchaseReportsApi } from "@/api/services/reports";
import { Alert } from "@/components/ui/Alert";
import { Figure, Figures } from "@/components/ui/Figures";
import { Skeleton } from "@/components/ui/Skeleton";
import { PERMISSIONS } from "@/constants/permissions";
import { friendlyErrorMessage } from "@/utils/apiError";
import { formatMoney, formatNumber } from "@/utils/format";
import { DEFAULT_PERIOD, FilterRow, PeriodFilter, periodToParams, type ReportPeriod } from "./shared/PeriodFilter";
import { OneReport, type ReportView } from "./shared/ReportViews";

const SUPPLIERS: ReportView = {
  key: "suppliers",
  label: "Suppliers",
  title: "Each supplier",
  load: purchaseReportsApi.supplierReport,
  columns: [
    { key: "supplier_name", label: "Supplier" },
    { key: "orders", label: "Orders", kind: "count" },
    { key: "outstanding", label: "Still to pay", kind: "money" },
    { key: "purchase_value", label: "Bought", kind: "money", bar: true },
  ],
  sort: "-purchase_value",
  empty: "Nothing was bought in these days",
  file: { path: "/reports/suppliers/", name: "suppliers" },
};

/** Sixteen days before the date they promised is -16. */
function delay(days: unknown): string | undefined {
  if (days === null || days === undefined) return undefined;
  const n = Math.round(Number(days));
  if (!n) return "On the promised day, on average";
  return `${Math.abs(n)} ${Math.abs(n) === 1 ? "day" : "days"} ${n < 0 ? "early" : "late"} on average`;
}

export function PurchaseReportsPanel() {
  const [period, setPeriod] = useState<ReportPeriod>(DEFAULT_PERIOD);
  const params = periodToParams(period);
  const summary = useQuery({ queryKey: ["report", "buying-summary", params], queryFn: () => purchaseReportsApi.summary(params) });
  const promises = useQuery({ queryKey: ["report", "supplier-promises", params], queryFn: () => purchaseReportsApi.supplierPerformance(params) });
  const n = (key: string) => Number(summary.data?.[key] ?? 0);
  const onTime = promises.data?.on_time_delivery_rate;

  return (
    <div className="flex flex-col gap-5">
      <FilterRow>
        <PeriodFilter value={period} onChange={setPeriod} />
      </FilterRow>
      {summary.error ? (
        <Alert variant="danger">{friendlyErrorMessage(summary.error)}</Alert>
      ) : !summary.data ? (
        <Skeleton className="h-24" />
      ) : (
        <Figures className="lg:grid-cols-4">
          <Figure label="Bought" value={formatMoney(n("purchase_value"))} note={`${formatNumber(n("purchase_orders"))} ${n("purchase_orders") === 1 ? "order" : "orders"}`} />
          <Figure label="Pieces that arrived" value={formatNumber(n("received_quantity"))} />
          <Figure label="Not all arrived yet" value={formatMoney(n("outstanding_purchases"))} note="Orders still open" />
          <Figure label="Delivered on time" value={onTime === null || onTime === undefined ? "-" : `${formatNumber(Math.round(Number(onTime) * 100))}%`} note={delay(promises.data?.average_delivery_delay_days) ?? "No delivery with a promised day"} />
        </Figures>
      )}
      <OneReport view={SUPPLIERS} params={params} permission={PERMISSIONS.reportsSuppliers.export} />
    </div>
  );
}
