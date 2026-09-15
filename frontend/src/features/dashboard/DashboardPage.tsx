import { useQuery } from "@tanstack/react-query";
import { AlertTriangle, Boxes, Receipt, ShoppingCart, Wallet } from "lucide-react";

import { reportsApi } from "@/api/services/reports";
import { Alert } from "@/components/ui/Alert";
import { Card, CardBody, CardHeader } from "@/components/ui/Card";
import { Skeleton } from "@/components/ui/Skeleton";
import { StatCard } from "@/components/ui/StatCard";
import { useAuth } from "@/auth/AuthContext";
import { useTenant } from "@/app/providers/TenantProvider";
import { formatMoney, formatNumber } from "@/utils/format";
import { friendlyErrorMessage } from "@/utils/apiError";
import { flattenRecentActivity } from "@/types/reports";

function greeting() {
  const hour = new Date().getHours();
  if (hour < 12) return "Good morning";
  if (hour < 17) return "Good afternoon";
  return "Good evening";
}

export function DashboardPage() {
  const { user } = useAuth();
  const { tenant } = useTenant();

  const { data, isLoading, isError, error } = useQuery({
    queryKey: ["dashboard"],
    queryFn: reportsApi.dashboard,
  });

  const { data: activityFeed } = useQuery({
    queryKey: ["dashboard", "recent-activity"],
    queryFn: reportsApi.recentActivity,
  });
  const activity = activityFeed ? flattenRecentActivity(activityFeed) : undefined;

  const currency = tenant?.currency ?? "NPR";

  return (
    <div className="flex flex-col gap-6">
      <div>
        <h1 className="text-xl font-semibold text-slate-900">
          {greeting()}, {user?.first_name || user?.email}
        </h1>
        <p className="text-sm text-slate-500">Here's what's happening with {tenant?.name ?? "your business"} today.</p>
      </div>

      {isError && (
        <Alert variant="danger" title="Couldn't load your dashboard">
          {friendlyErrorMessage(error)}
        </Alert>
      )}

      {isLoading ? (
        <div className="grid grid-cols-1 gap-4 sm:grid-cols-2 lg:grid-cols-4">
          {Array.from({ length: 4 }).map((_, i) => (
            <Skeleton key={i} className="h-28" />
          ))}
        </div>
      ) : data ? (
        <>
          <div className="grid grid-cols-1 gap-4 sm:grid-cols-2 lg:grid-cols-4">
            <StatCard label="Today's Sales" value={formatMoney(data.today.sales, currency)} icon={Receipt} tone="brand" />
            <StatCard label="Today's Orders" value={formatNumber(data.today.orders)} icon={ShoppingCart} tone="success" />
            <StatCard label="Low Stock" value={formatNumber(data.inventory.low_stock)} icon={Boxes} tone="warning" />
            <StatCard label="Out of Stock" value={formatNumber(data.inventory.out_of_stock)} icon={AlertTriangle} tone="danger" />
          </div>

          <div className="grid grid-cols-1 gap-4 lg:grid-cols-3">
            <Card>
              <CardHeader title="This Month" description={`${data.period.from} to ${data.period.to}`} />
              <CardBody className="flex flex-col gap-3">
                <Row label="Sales" value={formatMoney(data.monthly.sales, currency)} />
                <Row label="Expenses" value={formatMoney(data.monthly.expenses, currency)} />
                <Row
                  label="Growth"
                  value={`${Number(data.monthly.growth_percent) >= 0 ? "+" : ""}${data.monthly.growth_percent}%`}
                />
                {data.receivables_payables && (
                  <>
                    <Row
                      label="Receivables"
                      value={
                        data.receivables_payables.outstanding_receivables !== null
                          ? formatMoney(data.receivables_payables.outstanding_receivables, currency)
                          : "N/A"
                      }
                    />
                    <Row
                      label="Payables"
                      value={
                        data.receivables_payables.outstanding_payables !== null
                          ? formatMoney(data.receivables_payables.outstanding_payables, currency)
                          : "N/A"
                      }
                    />
                  </>
                )}
              </CardBody>
            </Card>

            <Card>
              <CardHeader title="Top Products" description="This month" />
              <CardBody>
                {data.top_products.length === 0 ? (
                  <EmptyRow />
                ) : (
                  <ul className="flex flex-col gap-2">
                    {data.top_products.map((p, i) => (
                      <li key={i} className="flex items-center justify-between text-sm">
                        <span className="truncate text-slate-700">{p.product_name}</span>
                        <span className="font-medium text-slate-900">{formatMoney(p.revenue ?? "0", currency)}</span>
                      </li>
                    ))}
                  </ul>
                )}
              </CardBody>
            </Card>

            <Card>
              <CardHeader title="Insights" />
              <CardBody>
                {data.insights.length === 0 ? (
                  <EmptyRow text="No new insights right now." />
                ) : (
                  <ul className="flex flex-col gap-2">
                    {data.insights.map((insight, i) => (
                      <li key={i}>
                        <Alert variant="info">{insight.message}</Alert>
                      </li>
                    ))}
                  </ul>
                )}
              </CardBody>
            </Card>
          </div>

          <Card>
            <CardHeader title="Recent Activity" />
            <CardBody>
              {!activity || activity.length === 0 ? (
                <EmptyRow text="No recent activity yet." />
              ) : (
                <ul className="flex flex-col divide-y divide-slate-100">
                  {activity.map((item, i) => (
                    <li key={i} className="flex items-center justify-between py-2 text-sm">
                      <span className="text-slate-700">{item.description}</span>
                      {item.amount && <span className="font-medium text-slate-900">{formatMoney(item.amount, currency)}</span>}
                    </li>
                  ))}
                </ul>
              )}
            </CardBody>
          </Card>
        </>
      ) : null}
    </div>
  );
}

function Row({ label, value }: { label: string; value: string }) {
  return (
    <div className="flex items-center justify-between text-sm">
      <span className="text-slate-500">{label}</span>
      <span className="font-medium text-slate-900">{value}</span>
    </div>
  );
}

function EmptyRow({ text = "No data yet." }: { text?: string }) {
  return (
    <div className="flex items-center gap-2 py-4 text-sm text-slate-400">
      <Wallet className="h-4 w-4" />
      {text}
    </div>
  );
}
