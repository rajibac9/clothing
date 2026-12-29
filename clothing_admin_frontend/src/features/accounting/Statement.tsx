import { BookOpen } from "lucide-react";

import { Badge } from "@/components/ui/Badge";
import { EmptyState } from "@/components/ui/EmptyState";
import { SumRow } from "@/components/ui/SumRow";
import type { BalanceSheetReport as BalanceSheet, PLAccountRow, ProfitAndLossReport as ProfitAndLoss } from "@/types/accounting";
import { formatMoney } from "@/utils/format";

function Section({ title, rows, totalLabel, total, none }: { title: string; rows: PLAccountRow[]; totalLabel: string; total: string; none: string }) {
  return (
    <section className="flex flex-col gap-2">
      <h3 className="mb-1 text-sm font-semibold text-slate-900">{title}</h3>
      {rows.map((r) => (
        <SumRow key={r.account_code} label={`${r.account_code} ${r.account_name}`} value={formatMoney(r.amount)} />
      ))}
      {!rows.length && <p className="text-sm text-slate-500">{none}</p>}
      <SumRow label={totalLabel} value={formatMoney(total)} total />
    </section>
  );
}

/** Rows of zeros would look like a shop that sold nothing. */
const EmptyBooks = () => <EmptyState icon={BookOpen} title="Nothing in the books yet" description="Once your accountant writes entries under Accounting, they are added up here." />;

/** What came in, what it cost, and what is left, from the accounting books. */
export function ProfitAndLossStatement({ data }: { data: ProfitAndLoss }) {
  if (!data.revenue_rows.length && !data.expense_rows.length && !Number(data.cogs_amount)) return <EmptyBooks />;
  return (
    <div className="flex max-w-2xl flex-col gap-7">
      <Section title="Earned" rows={data.revenue_rows} totalLabel="All earned" total={data.total_revenue} none="Nothing in the books for these days" />
      <section className="flex flex-col gap-2">
        <SumRow label="What the pieces cost you" value={formatMoney(data.cogs_amount)} />
        <SumRow label="Gross profit" value={formatMoney(data.gross_profit)} total />
      </section>
      <Section title="Spent on running the shop" rows={data.expense_rows} totalLabel="All spent" total={data.total_operating_expenses} none="No expenses in the books for these days" />
      <SumRow label="Net profit" value={formatMoney(data.net_profit)} total />
    </div>
  );
}

/** What the shop has and what it owes on one day. */
export function BalanceSheetStatement({ data }: { data: BalanceSheet }) {
  if (!data.asset_rows.length && !data.liability_rows.length && !data.equity_rows.length) return <EmptyBooks />;
  return (
    <div className="grid gap-x-12 gap-y-7 lg:grid-cols-2">
      <Section title="What the shop has" rows={data.asset_rows} totalLabel="Assets" total={data.total_assets} none="Nothing in the books yet" />
      <div className="flex flex-col gap-7">
        <Section title="What it owes" rows={data.liability_rows} totalLabel="Liabilities" total={data.total_liabilities} none="Nothing owed in the books" />
        <section className="flex flex-col gap-2">
          <h3 className="mb-1 text-sm font-semibold text-slate-900">What belongs to you</h3>
          {data.equity_rows.map((r) => (
            <SumRow key={r.account_code} label={`${r.account_code} ${r.account_name}`} value={formatMoney(r.amount)} />
          ))}
          <SumRow label="Earned this year" value={formatMoney(data.current_year_earnings)} />
          <SumRow label="Equity" value={formatMoney(data.total_equity)} total />
        </section>
      </div>
      <div>
        <Badge status={data.is_balanced ? "success" : "danger"}>{data.is_balanced ? "Both sides match" : "The two sides differ"}</Badge>
      </div>
    </div>
  );
}
