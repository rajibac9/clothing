import { useQuery } from "@tanstack/react-query";
import { useState } from "react";

import { purchaseReportsApi } from "@/api/services/reports";
import { Card, CardBody, CardHeader } from "@/components/ui/Card";
import { Tabs } from "@/components/ui/Tabs";
import { DEFAULT_PERIOD, PeriodFilter, periodToParams, type ReportPeriod } from "./shared/PeriodFilter";
import { ReportStatGrid, ReportTable } from "./shared/ReportViews";

export function PurchaseReportsPanel() {
  const [period, setPeriod] = useState<ReportPeriod>(DEFAULT_PERIOD);
  const [sub, setSub] = useState("suppliers");
  const params = periodToParams(period);

  const summary = useQuery({ queryKey: ["reports-purchases-summary", params], queryFn: () => purchaseReportsApi.summary(params) });
  const suppliers = useQuery({ queryKey: ["reports-purchases-suppliers", params], queryFn: () => purchaseReportsApi.supplierReport(params), enabled: sub === "suppliers" });
  const performance = useQuery({ queryKey: ["reports-purchases-performance", params], queryFn: () => purchaseReportsApi.supplierPerformance(params), enabled: sub === "performance" });

  return (
    <div className="flex flex-col gap-4">
      <PeriodFilter value={period} onChange={setPeriod} />
      <Card>
        <CardHeader title="Purchase Summary" />
        <CardBody><ReportStatGrid data={summary.data} isLoading={summary.isLoading} error={summary.error} /></CardBody>
      </Card>

      <Tabs items={[{ key: "suppliers", label: "Supplier Report" }, { key: "performance", label: "Delivery Performance" }]} active={sub} onChange={setSub} />

      <Card>
        <CardBody>
          {sub === "suppliers" && <ReportTable data={suppliers.data} isLoading={suppliers.isLoading} error={suppliers.error} />}
          {sub === "performance" && <ReportStatGrid data={performance.data} isLoading={performance.isLoading} error={performance.error} />}
        </CardBody>
      </Card>
    </div>
  );
}
