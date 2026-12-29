import { useQuery } from "@tanstack/react-query";
import { format } from "date-fns";
import { Link } from "react-router-dom";

import { reportsApi } from "@/api/services/reports";
import { useTenant } from "@/app/providers/TenantProvider";
import { useAuth } from "@/auth/AuthContext";
import { PageHeader } from "@/components/layout/PageHeader";
import { Alert } from "@/components/ui/Alert";
import { Card, CardBody, CardHeader } from "@/components/ui/Card";
import { Skeleton } from "@/components/ui/Skeleton";
import { PERMISSIONS } from "@/constants/permissions";
import { useCan } from "@/permissions/useCan";
import { flattenRecentActivity, type BusinessDashboard } from "@/types/reports";
import { friendlyErrorMessage } from "@/utils/apiError";
import { cn } from "@/utils/cn";
import { formatMoney, formatNumber, formatRelative } from "@/utils/format";

import { NeedsDoing } from "./NeedsDoing";
import { SalesOverTime } from "./SalesOverTime";

/** The day at a glance: what to do first, then how the shop is doing. */
export function DashboardPage() {
  const { user } = useAuth();
  const { tenant } = useTenant();
  const { can } = useCan();
  const seesReports = can(PERMISSIONS.reportsDashboard.view);
  const currency = tenant?.currency ?? "NPR";

  const { data, isLoading, error } = useQuery({ queryKey: ["dashboard"], queryFn: reportsApi.dashboard, enabled: seesReports });

  return (
    <div className="flex flex-col gap-5">
      <PageHeader title="Dashboard" description={`${format(new Date(), "EEEE, MMMM d")}${user?.first_name ? `. Hello, ${user.first_name}.` : ""}`} />
      {error && (
        <Alert variant="danger" title="Couldn't load the figures">
          {friendlyErrorMessage(error)}
        </Alert>
      )}
      <div className="grid items-start gap-4 lg:grid-cols-2">
        <NeedsDoing currency={currency} />
        {seesReports && (isLoading ? <Skeleton className="h-64" /> : data && <Figures data={data} currency={currency} />)}
      </div>
      {can(PERMISSIONS.reportsSales.view) && <SalesOverTime currency={currency} />}
      {seesReports && data && (
        <div className="grid items-start gap-4 lg:grid-cols-2">
          <TopProducts rows={data.top_products} currency={currency} />
          <RecentActivity currency={currency} />
        </div>
      )}
    </div>
  );
}

function Figures({ data, currency }: { data: BusinessDashboard; currency: string }) {
  const money = (v: string | undefined) => formatMoney(v ?? "0", currency);
  const { today, monthly, inventory, customers } = data;
  const growth = monthly.growth_percent === null ? null : Number(monthly.growth_percent);
  const owed = data.receivables_payables;

  return (
    <dl className="grid grid-cols-2 gap-px overflow-hidden rounded-xl border border-slate-200 bg-slate-200">
      <Figure label="Sold today" value={money(today.sales)} note={`${today.orders} ${today.orders === 1 ? "order" : "orders"}`} />
      <Figure
        label="Sold this month"
        value={money(monthly.sales)}
        note={growth === null ? "Nothing last month to compare with" : `${growth >= 0 ? "+" : "−"}${Math.abs(growth)}% on last month`}
        tone={growth === null ? undefined : growth >= 0 ? "good" : "bad"}
      />
      {monthly.profit !== undefined ? (
        <Figure label="Gross profit this month" value={money(monthly.profit)} note={monthly.margin_percent ? `${Math.round(Number(monthly.margin_percent))}% of sales` : undefined} />
      ) : (
        <Figure label="New customers this month" value={formatNumber(customers.new)} note={`${formatNumber(customers.total)} in all`} />
      )}
      <Figure label="Spent this month" value={money(monthly.expenses)} note="Expenses paid" />
      <Figure
        label="Stock value"
        value={money(inventory.inventory_value)}
        note={inventory.out_of_stock ? `${formatNumber(inventory.out_of_stock)} out of stock` : "Nothing out of stock"}
        tone={inventory.out_of_stock ? "bad" : undefined}
      />
      {owed && owed.outstanding_receivables !== null ? (
        <Figure label="Customers owe you" value={money(owed.outstanding_receivables)} note={owed.outstanding_payables !== null ? `You owe ${money(owed.outstanding_payables)}` : undefined} />
      ) : (
        <Figure label="Customers" value={formatNumber(customers.total)} note={`${formatNumber(customers.new)} new this month`} />
      )}
    </dl>
  );
}

function Figure({ label, value, note, tone }: { label: string; value: string; note?: string; tone?: "good" | "bad" }) {
  return (
    <div className="bg-surface px-4 py-3 sm:px-5">
      <dt className="text-[13px] text-slate-500">{label}</dt>
      <dd className="mt-0.5 text-lg font-semibold text-slate-900 sm:text-xl">{value}</dd>
      {note && <dd className={cn("text-[13px]", tone === "good" ? "text-success-600" : tone === "bad" ? "text-danger-600" : "text-slate-500")}>{note}</dd>}
    </div>
  );
}

function TopProducts({ rows, currency }: { rows: BusinessDashboard["top_products"]; currency: string }) {
  return (
    <Card>
      <CardHeader title="Best sellers this month" />
      {rows.length === 0 ? (
        <CardBody className="text-sm text-slate-500">Nothing sold yet this month.</CardBody>
      ) : (
        <ol className="divide-y divide-slate-100 text-sm">
          {rows.map((p) => (
            <li key={p.product_id ?? p.product_name} className="flex items-baseline gap-3 px-4 py-2.5 sm:px-5">
              <span className="min-w-0 flex-1 truncate font-medium text-slate-900">{p.product_name}</span>
              <span className="text-slate-500">{formatNumber(p.units_sold ?? 0)} sold</span>
              <span className="w-28 text-right font-medium tabular-nums text-slate-900">{formatMoney(p.net_sales ?? "0", currency)}</span>
            </li>
          ))}
        </ol>
      )}
    </Card>
  );
}

function RecentActivity({ currency }: { currency: string }) {
  const { data } = useQuery({ queryKey: ["dashboard", "recent-activity"], queryFn: reportsApi.recentActivity });
  const items = data ? flattenRecentActivity(data, 6) : [];
  return (
    <Card>
      <CardHeader title="Lately" />
      {items.length === 0 ? (
        <CardBody className="text-sm text-slate-500">Nothing has happened yet.</CardBody>
      ) : (
        <ul className="divide-y divide-slate-100 text-sm">
          {items.map((item) => (
            <li key={item.description} className="flex items-baseline gap-3 px-4 py-2.5 sm:px-5">
              {item.to ? (
                <Link to={item.to} className="min-w-0 flex-1 truncate font-medium text-slate-900 hover:text-brand-600 hover:underline">
                  {item.description}
                </Link>
              ) : (
                <span className="min-w-0 flex-1 truncate text-slate-700">{item.description}</span>
              )}
              <span className="hidden text-slate-500 sm:inline">{formatRelative(item.occurred_at)}</span>
              {item.amount && <span className="w-28 text-right tabular-nums text-slate-900">{formatMoney(item.amount, currency)}</span>}
            </li>
          ))}
        </ul>
      )}
    </Card>
  );
}
