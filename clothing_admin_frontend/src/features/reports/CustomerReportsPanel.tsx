import { useQuery } from "@tanstack/react-query";
import { useState } from "react";

import { customerReportsApi } from "@/api/services/reports";
import { Card, CardBody, CardHeader } from "@/components/ui/Card";
import { Tabs } from "@/components/ui/Tabs";
import { DEFAULT_PERIOD, PeriodFilter, periodToParams, type ReportPeriod } from "./shared/PeriodFilter";
import { ReportStatGrid, ReportTable } from "./shared/ReportViews";

export function CustomerReportsPanel() {
  const [period, setPeriod] = useState<ReportPeriod>(DEFAULT_PERIOD);
  const [sub, setSub] = useState("top");
  const params = periodToParams(period);

  const dashboard = useQuery({ queryKey: ["reports-customers-dashboard", params], queryFn: () => customerReportsApi.dashboard(params) });
  const segments = useQuery({ queryKey: ["reports-customers-segments", params], queryFn: () => customerReportsApi.segments(params) });
  const top = useQuery({ queryKey: ["reports-customers-top", params], queryFn: () => customerReportsApi.topCustomers(params), enabled: sub === "top" });
  const sales = useQuery({ queryKey: ["reports-customers-sales", params], queryFn: () => customerReportsApi.salesReport(params), enabled: sub === "sales" });

  return (
    <div className="flex flex-col gap-4">
      <PeriodFilter value={period} onChange={setPeriod} />
      <Card>
        <CardHeader title="Customer Dashboard" />
        <CardBody><ReportStatGrid data={dashboard.data} isLoading={dashboard.isLoading} error={dashboard.error} /></CardBody>
      </Card>
      <Card>
        <CardHeader title="Segments" description="Simple, documented filters (spec section 39) -- never an AI segmentation engine." />
        <CardBody><ReportStatGrid data={segments.data} isLoading={segments.isLoading} error={segments.error} /></CardBody>
      </Card>

      <Tabs items={[{ key: "top", label: "Top Customers" }, { key: "sales", label: "All Customer Sales" }]} active={sub} onChange={setSub} />

      <Card>
        <CardBody>
          {sub === "top" && <ReportTable data={top.data} isLoading={top.isLoading} error={top.error} />}
          {sub === "sales" && <ReportTable data={sales.data} isLoading={sales.isLoading} error={sales.error} />}
        </CardBody>
      </Card>
    </div>
  );
}
