import { useQuery } from "@tanstack/react-query";
import { useState } from "react";

import { salesReportsApi } from "@/api/services/reports";
import { Card, CardBody, CardHeader } from "@/components/ui/Card";
import { Tabs } from "@/components/ui/Tabs";
import { DEFAULT_PERIOD, PeriodFilter, periodToParams, type ReportPeriod } from "./shared/PeriodFilter";
import { ReportStatGrid, ReportTable } from "./shared/ReportViews";

export function SalesReportsPanel() {
  const [period, setPeriod] = useState<ReportPeriod>(DEFAULT_PERIOD);
  const [sub, setSub] = useState("summary");
  const params = periodToParams(period);

  const summary = useQuery({ queryKey: ["reports-sales-summary", params], queryFn: () => salesReportsApi.summary(params) });
  const topProducts = useQuery({ queryKey: ["reports-sales-top-products", params], queryFn: () => salesReportsApi.topProducts(params), enabled: sub === "top-products" });
  const worstProducts = useQuery({ queryKey: ["reports-sales-worst-products", params], queryFn: () => salesReportsApi.worstProducts(params), enabled: sub === "worst-products" });
  const byBranch = useQuery({ queryKey: ["reports-sales-branch", params], queryFn: () => salesReportsApi.byBranch(params), enabled: sub === "branch" });
  const byPaymentMethod = useQuery({ queryKey: ["reports-sales-payment", params], queryFn: () => salesReportsApi.byPaymentMethod(params), enabled: sub === "payment-method" });
  const byCashier = useQuery({ queryKey: ["reports-sales-cashier", params], queryFn: () => salesReportsApi.byCashier(params), enabled: sub === "cashier" });
  const byCategory = useQuery({ queryKey: ["reports-sales-category", params], queryFn: () => salesReportsApi.byCategory(params), enabled: sub === "category" });
  const byBrand = useQuery({ queryKey: ["reports-sales-brand", params], queryFn: () => salesReportsApi.byBrand(params), enabled: sub === "brand" });
  const byChannel = useQuery({ queryKey: ["reports-sales-channel", params], queryFn: () => salesReportsApi.byChannel(params), enabled: sub === "channel" });

  return (
    <div className="flex flex-col gap-4">
      <PeriodFilter value={period} onChange={setPeriod} />

      <Card>
        <CardHeader title="Summary" />
        <CardBody><ReportStatGrid data={summary.data} isLoading={summary.isLoading} error={summary.error} /></CardBody>
      </Card>

      <Tabs
        items={[
          { key: "top-products", label: "Top Products" },
          { key: "worst-products", label: "Worst Products" },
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
        <CardBody>
          {sub === "top-products" && <ReportTable data={topProducts.data} isLoading={topProducts.isLoading} error={topProducts.error} />}
          {sub === "worst-products" && <ReportTable data={worstProducts.data} isLoading={worstProducts.isLoading} error={worstProducts.error} />}
          {sub === "category" && <ReportTable data={byCategory.data} isLoading={byCategory.isLoading} error={byCategory.error} />}
          {sub === "brand" && <ReportTable data={byBrand.data} isLoading={byBrand.isLoading} error={byBrand.error} />}
          {sub === "branch" && <ReportTable data={byBranch.data} isLoading={byBranch.isLoading} error={byBranch.error} />}
          {sub === "channel" && (
            <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
              <div>
                <p className="mb-2 text-sm font-semibold text-slate-700">POS</p>
                <ReportStatGrid data={byChannel.data?.pos} isLoading={byChannel.isLoading} error={byChannel.error} />
              </div>
              <div>
                <p className="mb-2 text-sm font-semibold text-slate-700">Sales (direct)</p>
                <ReportStatGrid data={byChannel.data?.sales} isLoading={byChannel.isLoading} error={byChannel.error} />
              </div>
            </div>
          )}
          {sub === "payment-method" && <ReportTable data={byPaymentMethod.data} isLoading={byPaymentMethod.isLoading} error={byPaymentMethod.error} />}
          {sub === "cashier" && <ReportTable data={byCashier.data} isLoading={byCashier.isLoading} error={byCashier.error} />}
        </CardBody>
      </Card>
    </div>
  );
}
