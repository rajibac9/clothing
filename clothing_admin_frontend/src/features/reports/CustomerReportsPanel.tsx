import { useQuery } from "@tanstack/react-query";
import { useState } from "react";

import { customerReportsApi } from "@/api/services/reports";
import { Alert } from "@/components/ui/Alert";
import { Figure, Figures } from "@/components/ui/Figures";
import { Skeleton } from "@/components/ui/Skeleton";
import { PERMISSIONS } from "@/constants/permissions";
import { friendlyErrorMessage } from "@/utils/apiError";
import { formatNumber } from "@/utils/format";
import { DEFAULT_PERIOD, FilterRow, PeriodFilter, periodToParams, type ReportPeriod } from "./shared/PeriodFilter";
import { OneReport, type ReportView } from "./shared/ReportViews";

const BUYERS: ReportView = {
  key: "buyers",
  label: "Buyers",
  title: "Who bought",
  load: customerReportsApi.salesReport,
  columns: [
    { key: "customer_name", label: "Customer" },
    { key: "orders", label: "Orders", kind: "count" },
    { key: "average_order", label: "Average order", kind: "money" },
    { key: "returns", label: "Refunded", kind: "money", quiet: true },
    { key: "net_spend", label: "Spent", kind: "money", bar: true },
  ],
  sort: "-net_spend",
  empty: "Nobody bought in these days",
  file: { path: "/reports/customers/sales/", name: "customers" },
};

export function CustomerReportsPanel() {
  const [period, setPeriod] = useState<ReportPeriod>(DEFAULT_PERIOD);
  const params = periodToParams(period);
  const { data, error } = useQuery({ queryKey: ["report", "customers-summary", params], queryFn: () => customerReportsApi.dashboard(params) });
  const n = (key: string) => formatNumber(Number(data?.[key] ?? 0));

  return (
    <div className="flex flex-col gap-5">
      <FilterRow>
        <PeriodFilter value={period} onChange={setPeriod} />
      </FilterRow>
      {error ? (
        <Alert variant="danger">{friendlyErrorMessage(error)}</Alert>
      ) : !data ? (
        <Skeleton className="h-24" />
      ) : (
        <Figures className="lg:grid-cols-4">
          <Figure label="Bought in these days" value={n("active_customers")} note={`Out of ${n("total_customers")} customers`} />
          <Figure label="New" value={n("new_customers")} />
          <Figure label="Came back" value={n("returning_customers")} note="Had bought before" />
          <Figure label="Didn't buy" value={n("inactive_customers")} />
        </Figures>
      )}
      <OneReport view={BUYERS} params={params} permission={PERMISSIONS.reportsCustomers.export} />
    </div>
  );
}
