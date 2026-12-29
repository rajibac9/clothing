import { useQuery } from "@tanstack/react-query";
import { useState } from "react";
import { Link } from "react-router-dom";

import { financialReportsApi, type Row } from "@/api/services/reports";
import { Alert } from "@/components/ui/Alert";
import { Card, CardBody, CardHeader } from "@/components/ui/Card";
import { EmptyState } from "@/components/ui/EmptyState";
import { Figure, Figures } from "@/components/ui/Figures";
import { Skeleton } from "@/components/ui/Skeleton";
import { Tabs } from "@/components/ui/Tabs";
import { PERMISSIONS } from "@/constants/permissions";
import { BalanceSheetStatement, ProfitAndLossStatement } from "@/features/accounting/Statement";
import { Can } from "@/permissions/Can";
import type { BalanceSheetReport as BalanceSheet, ProfitAndLossReport as ProfitAndLoss } from "@/types/accounting";
import { friendlyErrorMessage } from "@/utils/apiError";
import { formatMoney } from "@/utils/format";
import { DEFAULT_PERIOD, FilterRow, PeriodFilter, periodToParams, type ReportPeriod } from "./shared/PeriodFilter";
import { ReportTable } from "./shared/ReportTable";

type Params = ReturnType<typeof periodToParams>;

/** From the accounting books. Kept behind its own permission. */
export function FinancialReportsPanel() {
  const [period, setPeriod] = useState<ReportPeriod>(DEFAULT_PERIOD);
  const [view, setView] = useState("profit");
  const params = periodToParams(period);
  const owed = view === "owed-to-you" || view === "you-owe";

  return (
    <Can code={PERMISSIONS.reportsFinancial.view} fallback={<p className="text-sm text-slate-500">You don&rsquo;t have access to money reports.</p>}>
      <div className="flex flex-col gap-5">
        <Tabs
          inner
          items={[
            { key: "profit", label: "Profit and loss" },
            { key: "balance", label: "Balance sheet" },
            { key: "owed-to-you", label: "Who owes you" },
            { key: "you-owe", label: "Who you owe" },
            { key: "tax", label: "Tax" },
          ]}
          active={view}
          onChange={setView}
        />
        {!owed && (
          <FilterRow>
            <PeriodFilter value={period} onChange={setPeriod} />
          </FilterRow>
        )}
        {view === "profit" && <Profit params={params} />}
        {view === "balance" && <Balance params={params} />}
        {view === "owed-to-you" && <Owed key="in" title="Who owes you" who={{ key: "customer_name", label: "Customer" }} load={financialReportsApi.receivables} empty="Nobody owes you anything" />}
        {view === "you-owe" && <Owed key="out" title="Who you owe" who={{ key: "supplier_name", label: "Supplier" }} load={financialReportsApi.payables} empty="You owe nobody anything" />}
        {view === "tax" && <Tax params={params} />}
      </div>
    </Can>
  );
}

const Trouble = ({ error }: { error: unknown }) => <Alert variant="danger">{friendlyErrorMessage(error)}</Alert>;

function Profit({ params }: { params: Params }) {
  const { data, error } = useQuery({ queryKey: ["report", "profit", params], queryFn: () => financialReportsApi.profitAndLoss(params) as unknown as Promise<ProfitAndLoss> });
  if (error) return <Trouble error={error} />;
  if (!data) return <Skeleton className="h-72" />;
  return (
    <Card>
      <CardHeader title="Profit and loss" description="From your accounting books. For profit straight from the orders, look under Sales." />
      <CardBody>
        <ProfitAndLossStatement data={data} />
      </CardBody>
    </Card>
  );
}

function Balance({ params }: { params: Params }) {
  const { data, error } = useQuery({ queryKey: ["report", "balance", params], queryFn: () => financialReportsApi.balanceSheet(params) as unknown as Promise<BalanceSheet> });
  if (error) return <Trouble error={error} />;
  if (!data) return <Skeleton className="h-72" />;
  return (
    <Card>
      <CardHeader title="Balance sheet" description="From your accounting books, on the last of these days." />
      <CardBody>
        <BalanceSheetStatement data={data} />
      </CardBody>
    </Card>
  );
}

function Owed({ title, who, load, empty }: { title: string; who: { key: string; label: string }; load: () => Promise<{ available: boolean; rows: Row[] }>; empty: string }) {
  const { data, error } = useQuery({ queryKey: ["report", title], queryFn: load });
  if (data && !data.available)
    return (
      <Card>
        <EmptyState
          title="Accounting isn't set up yet"
          description="Once the accounts are there, this shows each name and the amount."
          action={
            <Link to="/app/accounting" className="text-sm font-medium text-brand-700 hover:underline">
              Open accounting
            </Link>
          }
        />
      </Card>
    );
  return (
    <Card>
      <CardHeader title={title} />
      <CardBody>
        <ReportTable rows={data?.rows} error={error} columns={[who, { key: "outstanding", label: "Amount", kind: "money", bar: true }]} sort="-outstanding" empty={empty} />
      </CardBody>
    </Card>
  );
}

function Tax({ params }: { params: Params }) {
  const { data, error } = useQuery({ queryKey: ["report", "tax", params], queryFn: () => financialReportsApi.tax(params) });
  if (error) return <Trouble error={error} />;
  if (!data) return <Skeleton className="h-24" />;
  return (
    <Figures className="max-w-2xl">
      <Figure label="Sales that carry tax" value={formatMoney(Number(data.taxable_sales ?? 0))} />
      <Figure label="Tax added on top" value={formatMoney(Number(data.tax_collected ?? 0))} note="Tax already inside a price isn't counted here" />
    </Figures>
  );
}
