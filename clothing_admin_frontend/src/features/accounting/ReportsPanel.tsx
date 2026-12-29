import { useQuery } from "@tanstack/react-query";
import { useState } from "react";

import { accountsApi, accountingReportsApi } from "@/api/services/accounting";
import { Badge } from "@/components/ui/Badge";
import { Card, CardBody, CardHeader } from "@/components/ui/Card";
import { Input, Select } from "@/components/ui/Field";
import { TableSkeleton } from "@/components/ui/Skeleton";
import { Figure, Figures } from "@/components/ui/Figures";
import { Tabs } from "@/components/ui/Tabs";
import { BalanceSheetStatement, ProfitAndLossStatement } from "./Statement";
import { formatDate, formatMoney } from "@/utils/format";

/** Every figure here is read directly from apps.accounting's own report
 * services -- no total, balance, or running figure is ever re-derived
 * in the frontend (Phase 26 spec section 69/32). */
export function ReportsPanel() {
  const [report, setReport] = useState("trial-balance");

  return (
    <div className="flex flex-col gap-4">
      <Tabs
        items={[
          { key: "trial-balance", label: "Trial balance" },
          { key: "profit-loss", label: "Profit and loss" },
          { key: "balance-sheet", label: "Balance sheet" },
          { key: "general-ledger", label: "One account" },
        ]}
        active={report}
        onChange={setReport}
      />
      {report === "trial-balance" && <TrialBalanceReport />}
      {report === "profit-loss" && <ProfitAndLossReport />}
      {report === "balance-sheet" && <BalanceSheetReport />}
      {report === "general-ledger" && <GeneralLedgerReportPanel />}
    </div>
  );
}

function TrialBalanceReport() {
  const [asOfDate, setAsOfDate] = useState("");
  const { data, isLoading } = useQuery({ queryKey: ["trial-balance", asOfDate], queryFn: () => accountingReportsApi.trialBalance({ as_of_date: asOfDate || undefined }) });

  return (
    <Card>
      <CardHeader title="Trial balance" action={<Input aria-label="As it was on" type="date" value={asOfDate} onChange={(e) => setAsOfDate(e.target.value)} className="h-9" />} />
      <CardBody>
        {isLoading || !data ? (
          <TableSkeleton cols={3} />
        ) : (
          <>
            <table className="w-full text-left text-sm">
              <thead className="border-b border-slate-200 text-[13px] text-slate-500 [&_th]:font-medium"><tr><th className="py-2.5">Account</th><th className="py-2.5 text-right">Debit</th><th className="py-2.5 text-right">Credit</th></tr></thead>
              <tbody className="divide-y divide-slate-100">
                {data.rows.map((r) => (
                  <tr key={r.account_code}>
                    <td className="py-2.5"><span className="mr-2 text-slate-500">{r.account_code}</span>{r.account_name}</td>
                    <td className="py-2.5 text-right">{Number(r.debit_balance) > 0 ? formatMoney(r.debit_balance) : "-"}</td>
                    <td className="py-2.5 text-right">{Number(r.credit_balance) > 0 ? formatMoney(r.credit_balance) : "-"}</td>
                  </tr>
                ))}
              </tbody>
              <tfoot>
                <tr className="border-t border-slate-200 font-semibold text-slate-900">
                  <td className="py-2.5">Total</td>
                  <td className="py-2.5 text-right">{formatMoney(data.total_debit_balance)}</td>
                  <td className="py-2.5 text-right">{formatMoney(data.total_credit_balance)}</td>
                </tr>
              </tfoot>
            </table>
            <div className="mt-3"><Badge status={data.is_balanced ? "success" : "danger"}>{data.is_balanced ? "Both sides match" : "The two sides differ"}</Badge></div>
          </>
        )}
      </CardBody>
    </Card>
  );
}

function ProfitAndLossReport() {
  const today = new Date().toISOString().slice(0, 10);
  const monthStart = today.slice(0, 8) + "01";
  const [dateFrom, setDateFrom] = useState(monthStart);
  const [dateTo, setDateTo] = useState(today);
  const { data, isLoading } = useQuery({ queryKey: ["profit-loss", dateFrom, dateTo], queryFn: () => accountingReportsApi.profitAndLoss({ date_from: dateFrom, date_to: dateTo }) });

  return (
    <Card>
      <CardHeader
        title="Profit and loss"
        action={
          <div className="flex gap-2">
            <Input aria-label="From" type="date" value={dateFrom} onChange={(e) => setDateFrom(e.target.value)} className="h-9" />
            <Input aria-label="To" type="date" value={dateTo} onChange={(e) => setDateTo(e.target.value)} className="h-9" />
          </div>
        }
      />
      <CardBody>
        {isLoading || !data ? (
          <TableSkeleton cols={3} />
        ) : (
          <ProfitAndLossStatement data={data} />
        )}
      </CardBody>
    </Card>
  );
}

function BalanceSheetReport() {
  const [asOfDate, setAsOfDate] = useState("");
  const { data, isLoading } = useQuery({ queryKey: ["balance-sheet", asOfDate], queryFn: () => accountingReportsApi.balanceSheet({ as_of_date: asOfDate || undefined }) });

  return (
    <Card>
      <CardHeader title="Balance sheet" action={<Input aria-label="As it was on" type="date" value={asOfDate} onChange={(e) => setAsOfDate(e.target.value)} className="h-9" />} />
      <CardBody>
        {isLoading || !data ? (
          <TableSkeleton cols={3} />
        ) : (
          <BalanceSheetStatement data={data} />
        )}
      </CardBody>
    </Card>
  );
}

function GeneralLedgerReportPanel() {
  const { data: accounts } = useQuery({ queryKey: ["accounting-accounts", "options"], queryFn: () => accountsApi.list({ page_size: 200, ordering: "code" }) });
  const [accountId, setAccountId] = useState("");
  const { data, isLoading } = useQuery({ queryKey: ["general-ledger", accountId], queryFn: () => accountingReportsApi.generalLedger({ account: accountId }), enabled: !!accountId });

  const accountOptions = (accounts?.results ?? []).map((a) => ({ value: a.id, label: `${a.code} ${a.name}` }));

  return (
    <Card>
      <CardHeader title="Everything in one account" />
      <CardBody className="flex flex-col gap-4">
        <Select label="Account" required placeholder="Select an account" options={accountOptions} value={accountId} onChange={(e) => setAccountId(e.target.value)} />
        {isLoading && <TableSkeleton cols={5} />}
        {data && (
          <>
            <Figures className="shadow-none lg:grid-cols-4">
              <Figure label="Before" value={formatMoney(data.opening_balance)} />
              <Figure label="Debit" value={formatMoney(data.total_debit)} />
              <Figure label="Credit" value={formatMoney(data.total_credit)} />
              <Figure label="Now" value={formatMoney(data.closing_balance)} />
            </Figures>
            <table className="w-full text-left text-sm">
              <thead className="border-b border-slate-200 text-[13px] text-slate-500 [&_th]:font-medium"><tr><th className="py-2.5">Number</th><th className="py-2.5">Date</th><th className="py-2.5">Description</th><th className="py-2.5 text-right">Debit</th><th className="py-2.5 text-right">Credit</th><th className="py-2.5 text-right">Balance</th></tr></thead>
              <tbody className="divide-y divide-slate-100">
                {data.lines.map((l, i) => (
                  <tr key={i}>
                    <td className="py-2.5 font-medium text-slate-900">{l.journal_number}</td>
                    <td className="py-2.5">{formatDate(l.entry_date)}</td>
                    <td className="py-2.5">{l.description}</td>
                    <td className="py-2.5 text-right">{Number(l.debit) > 0 ? formatMoney(l.debit) : "-"}</td>
                    <td className="py-2.5 text-right">{Number(l.credit) > 0 ? formatMoney(l.credit) : "-"}</td>
                    <td className="py-2.5 text-right">{formatMoney(l.running_balance)}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </>
        )}
      </CardBody>
    </Card>
  );
}
