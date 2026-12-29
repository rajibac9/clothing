import { useQuery } from "@tanstack/react-query";
import { useState } from "react";

import { financialReportsApi } from "@/api/services/reports";
import { Alert } from "@/components/ui/Alert";
import { Card, CardBody, CardHeader } from "@/components/ui/Card";
import { Tabs } from "@/components/ui/Tabs";
import { Can } from "@/permissions/Can";
import { PERMISSIONS } from "@/constants/permissions";
import { DEFAULT_PERIOD, PeriodFilter, periodToParams, type ReportPeriod } from "./shared/PeriodFilter";
import { ReportStatGrid, ReportTable } from "./shared/ReportViews";

/** Kept behind its own `reports.financial.view` permission, separate
 * from the ordinary domain reports above (spec section 66's own
 * "sensitive, keep separate" resource) -- these ALSO duplicate nothing
 * from the Accounting page's own P&L/Balance Sheet tab: this is
 * apps.reports's own read-only wrapper cluster, distinct from
 * apps.accounting's live ledger reports. */
export function FinancialReportsPanel() {
  const [period, setPeriod] = useState<ReportPeriod>(DEFAULT_PERIOD);
  const [sub, setSub] = useState("profit-loss");
  const params = periodToParams(period);

  const pnl = useQuery({ queryKey: ["reports-financial-pnl", params], queryFn: () => financialReportsApi.profitAndLoss(params), enabled: sub === "profit-loss" });
  const balanceSheet = useQuery({ queryKey: ["reports-financial-bs", params], queryFn: () => financialReportsApi.balanceSheet(params), enabled: sub === "balance-sheet" });
  const cashFlow = useQuery({ queryKey: ["reports-financial-cash-flow"], queryFn: () => financialReportsApi.cashFlow(), enabled: sub === "cash-flow" });
  const receivables = useQuery({ queryKey: ["reports-financial-receivables"], queryFn: () => financialReportsApi.receivables(), enabled: sub === "receivables" });
  const payables = useQuery({ queryKey: ["reports-financial-payables"], queryFn: () => financialReportsApi.payables(), enabled: sub === "payables" });
  const tax = useQuery({ queryKey: ["reports-financial-tax", params], queryFn: () => financialReportsApi.tax(params), enabled: sub === "tax" });

  return (
    <Can code={PERMISSIONS.reportsFinancial.view} fallback={<p className="text-sm text-slate-500">You don't have access to financial reports.</p>}>
      <div className="flex flex-col gap-4">
        <PeriodFilter value={period} onChange={setPeriod} />
        <Tabs
          items={[
            { key: "profit-loss", label: "Profit & Loss" },
            { key: "balance-sheet", label: "Balance Sheet" },
            { key: "cash-flow", label: "Cash Flow" },
            { key: "receivables", label: "Receivables" },
            { key: "payables", label: "Payables" },
            { key: "tax", label: "Tax" },
          ]}
          active={sub}
          onChange={setSub}
        />
        <Card>
          <CardHeader title="Financial Report" />
          <CardBody>
            {sub === "profit-loss" && <ReportStatGrid data={pnl.data} isLoading={pnl.isLoading} error={pnl.error} />}
            {sub === "balance-sheet" && <ReportStatGrid data={balanceSheet.data} isLoading={balanceSheet.isLoading} error={balanceSheet.error} />}
            {sub === "cash-flow" && (
              cashFlow.data && !cashFlow.data.available ? (
                <Alert variant="info" title="Not available">{cashFlow.data.reason}</Alert>
              ) : (
                <ReportStatGrid data={cashFlow.data} isLoading={cashFlow.isLoading} error={cashFlow.error} />
              )
            )}
            {sub === "receivables" && (
              receivables.data && !receivables.data.available ? (
                <Alert variant="info" title="Not available">{receivables.data.reason}</Alert>
              ) : (
                <ReportTable data={receivables.data?.rows} isLoading={receivables.isLoading} error={receivables.error} />
              )
            )}
            {sub === "payables" && (
              payables.data && !payables.data.available ? (
                <Alert variant="info" title="Not available">{payables.data.reason}</Alert>
              ) : (
                <ReportTable data={payables.data?.rows} isLoading={payables.isLoading} error={payables.error} />
              )
            )}
            {sub === "tax" && <ReportStatGrid data={tax.data} isLoading={tax.isLoading} error={tax.error} />}
          </CardBody>
        </Card>
      </div>
    </Can>
  );
}
