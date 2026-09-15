import { useQuery } from "@tanstack/react-query";
import { useState } from "react";

import { accountsApi, accountingReportsApi } from "@/api/services/accounting";
import { Badge } from "@/components/ui/Badge";
import { Card, CardBody, CardHeader } from "@/components/ui/Card";
import { Input, Select } from "@/components/ui/Field";
import { Tabs } from "@/components/ui/Tabs";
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
          { key: "trial-balance", label: "Trial Balance" },
          { key: "profit-loss", label: "Profit & Loss" },
          { key: "balance-sheet", label: "Balance Sheet" },
          { key: "general-ledger", label: "General Ledger" },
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
      <CardHeader title="Trial Balance" action={<Input label="" type="date" value={asOfDate} onChange={(e) => setAsOfDate(e.target.value)} className="h-9" />} />
      <CardBody>
        {isLoading || !data ? (
          <p className="py-6 text-center text-sm text-slate-500">Loading...</p>
        ) : (
          <>
            <table className="w-full text-left text-sm">
              <thead className="text-xs uppercase text-slate-400"><tr><th className="py-1.5">Account</th><th className="py-1.5">Debit</th><th className="py-1.5">Credit</th></tr></thead>
              <tbody className="divide-y divide-slate-100">
                {data.rows.map((r) => (
                  <tr key={r.account_code}>
                    <td className="py-1.5">{r.account_code} — {r.account_name}</td>
                    <td className="py-1.5">{Number(r.debit_balance) > 0 ? formatMoney(r.debit_balance) : "-"}</td>
                    <td className="py-1.5">{Number(r.credit_balance) > 0 ? formatMoney(r.credit_balance) : "-"}</td>
                  </tr>
                ))}
              </tbody>
              <tfoot>
                <tr className="border-t border-slate-200 font-semibold text-slate-900">
                  <td className="py-1.5">Total</td>
                  <td className="py-1.5">{formatMoney(data.total_debit_balance)}</td>
                  <td className="py-1.5">{formatMoney(data.total_credit_balance)}</td>
                </tr>
              </tfoot>
            </table>
            <div className="mt-3"><Badge status={data.is_balanced ? "success" : "danger"}>{data.is_balanced ? "Balanced" : "Out of Balance"}</Badge></div>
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
        title="Profit & Loss"
        action={
          <div className="flex gap-2">
            <Input type="date" value={dateFrom} onChange={(e) => setDateFrom(e.target.value)} className="h-9" />
            <Input type="date" value={dateTo} onChange={(e) => setDateTo(e.target.value)} className="h-9" />
          </div>
        }
      />
      <CardBody>
        {isLoading || !data ? (
          <p className="py-6 text-center text-sm text-slate-500">Loading...</p>
        ) : (
          <div className="flex flex-col gap-4 text-sm">
            <Section title="Revenue" rows={data.revenue_rows} total={data.total_revenue} />
            <Row label="Gross Profit" value={formatMoney(data.gross_profit)} bold />
            <Section title="Operating Expenses" rows={data.expense_rows} total={data.total_operating_expenses} />
            <Row label="Net Profit" value={formatMoney(data.net_profit)} bold />
          </div>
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
      <CardHeader title="Balance Sheet" action={<Input type="date" value={asOfDate} onChange={(e) => setAsOfDate(e.target.value)} className="h-9" />} />
      <CardBody>
        {isLoading || !data ? (
          <p className="py-6 text-center text-sm text-slate-500">Loading...</p>
        ) : (
          <div className="flex flex-col gap-4 text-sm">
            <Section title="Assets" rows={data.asset_rows} total={data.total_assets} />
            <Section title="Liabilities" rows={data.liability_rows} total={data.total_liabilities} />
            <Section title="Equity" rows={data.equity_rows} total={data.total_equity} />
            <Row label="Current Year Earnings" value={formatMoney(data.current_year_earnings)} />
            <div><Badge status={data.is_balanced ? "success" : "danger"}>{data.is_balanced ? "Balanced" : "Out of Balance"}</Badge></div>
          </div>
        )}
      </CardBody>
    </Card>
  );
}

function GeneralLedgerReportPanel() {
  const { data: accounts } = useQuery({ queryKey: ["accounting-accounts", "options"], queryFn: () => accountsApi.list({ page_size: 200, ordering: "code" }) });
  const [accountId, setAccountId] = useState("");
  const { data, isLoading } = useQuery({ queryKey: ["general-ledger", accountId], queryFn: () => accountingReportsApi.generalLedger({ account: accountId }), enabled: !!accountId });

  const accountOptions = (accounts?.results ?? []).map((a) => ({ value: a.id, label: `${a.code} — ${a.name}` }));

  return (
    <Card>
      <CardHeader title="General Ledger" />
      <CardBody className="flex flex-col gap-4">
        <Select label="Account" required placeholder="Select an account" options={accountOptions} value={accountId} onChange={(e) => setAccountId(e.target.value)} />
        {isLoading && <p className="text-sm text-slate-500">Loading...</p>}
        {data && (
          <>
            <div className="grid grid-cols-2 gap-4 sm:grid-cols-4 text-sm">
              <div><p className="text-xs uppercase text-slate-400">Opening Balance</p><p>{formatMoney(data.opening_balance)}</p></div>
              <div><p className="text-xs uppercase text-slate-400">Closing Balance</p><p>{formatMoney(data.closing_balance)}</p></div>
              <div><p className="text-xs uppercase text-slate-400">Total Debit</p><p>{formatMoney(data.total_debit)}</p></div>
              <div><p className="text-xs uppercase text-slate-400">Total Credit</p><p>{formatMoney(data.total_credit)}</p></div>
            </div>
            <table className="w-full text-left text-sm">
              <thead className="text-xs uppercase text-slate-400"><tr><th className="py-1.5">Journal #</th><th className="py-1.5">Date</th><th className="py-1.5">Description</th><th className="py-1.5">Debit</th><th className="py-1.5">Credit</th><th className="py-1.5">Balance</th></tr></thead>
              <tbody className="divide-y divide-slate-100">
                {data.lines.map((l, i) => (
                  <tr key={i}>
                    <td className="py-1.5 font-medium text-slate-900">{l.journal_number}</td>
                    <td className="py-1.5">{formatDate(l.entry_date)}</td>
                    <td className="py-1.5">{l.description}</td>
                    <td className="py-1.5">{Number(l.debit) > 0 ? formatMoney(l.debit) : "-"}</td>
                    <td className="py-1.5">{Number(l.credit) > 0 ? formatMoney(l.credit) : "-"}</td>
                    <td className="py-1.5">{formatMoney(l.running_balance)}</td>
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

function Section({ title, rows, total }: { title: string; rows: { account_code: string; account_name: string; amount: string }[]; total: string }) {
  return (
    <div>
      <p className="mb-1 text-xs font-semibold uppercase tracking-wide text-slate-400">{title}</p>
      {rows.map((r) => (
        <Row key={r.account_code} label={`${r.account_code} — ${r.account_name}`} value={formatMoney(r.amount)} />
      ))}
      <Row label={`Total ${title}`} value={formatMoney(total)} bold />
    </div>
  );
}

function Row({ label, value, bold }: { label: string; value: string; bold?: boolean }) {
  return (
    <div className={`flex items-center justify-between ${bold ? "border-t border-slate-100 pt-1.5 font-semibold text-slate-900" : "text-slate-600"}`}>
      <span>{label}</span>
      <span>{value}</span>
    </div>
  );
}
