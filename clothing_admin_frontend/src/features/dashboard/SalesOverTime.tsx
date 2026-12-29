import { useQuery } from "@tanstack/react-query";

import { salesReportsApi } from "@/api/services/reports";
import { BarList } from "@/components/charts/BarList";
import { ColumnChart } from "@/components/charts/ColumnChart";
import { Alert } from "@/components/ui/Alert";
import { Card, CardBody, CardHeader } from "@/components/ui/Card";
import { Skeleton } from "@/components/ui/Skeleton";
import { useUrlState } from "@/hooks/useUrlState";
import { friendlyErrorMessage } from "@/utils/apiError";
import { cn } from "@/utils/cn";
import { formatMoney } from "@/utils/format";

import { RANGES, trendColumns, trendQuery, type TrendRow } from "./sales";

/** Sales over time and where they came from, for one choice of days. */
export function SalesOverTime({ currency }: { currency: string }) {
  const [range, setRange] = useUrlState("days", "30");
  const { days } = RANGES.find((r) => r.key === range) ?? RANGES[1];
  const params = trendQuery(days);
  const money = (n: number) => formatMoney(n, currency);

  const trend = useQuery({ queryKey: ["dashboard", "trend", params], queryFn: () => salesReportsApi.trend(params), placeholderData: (before) => before });
  const channels = useQuery({ queryKey: ["dashboard", "channels", params], queryFn: () => salesReportsApi.byChannel(params), placeholderData: (before) => before });

  const rows = (trend.data ?? []) as unknown as TrendRow[];
  const columns = trendColumns(rows, days);
  const total = columns.reduce((sum, c) => sum + c.value, 0);
  const orders = rows.reduce((sum, r) => sum + r.orders, 0);
  const bars = (channels.data?.channels ?? [])
    .map((c) => ({ key: String(c.key), label: String(c.label), value: Number(c.sales), note: `${c.orders} ${c.orders === 1 ? "order" : "orders"}${Number(c.cancelled) ? `, ${c.cancelled} cancelled` : ""}` }))
    .sort((a, b) => b.value - a.value);
  const error = trend.error ?? channels.error;

  return (
    <section aria-label="Sales over time" className="flex flex-col gap-3">
      <div role="group" aria-label="Days shown" className="flex w-fit rounded-lg border border-slate-200 bg-surface p-0.5">
        {RANGES.map((r) => (
          <button
            key={r.key}
            type="button"
            aria-pressed={r.days === days}
            onClick={() => setRange(r.key)}
            className={cn("rounded-md px-2.5 py-1 text-[13px]", r.days === days ? "bg-slate-100 font-medium text-slate-900" : "text-slate-500 hover:text-slate-900")}
          >
            {r.label}
          </button>
        ))}
      </div>
      {error ? (
        <Alert variant="danger" title="Couldn't load the sales">
          {friendlyErrorMessage(error)}
        </Alert>
      ) : (
        <div className="grid items-start gap-4 lg:grid-cols-3">
          <Card className="lg:col-span-2">
            <CardHeader title="Sales" description="What customers were charged, delivery included" />
            <CardBody>
              {trend.isLoading ? (
                <Skeleton className="h-72" />
              ) : (
                <>
                  <p className="mb-3 text-2xl font-semibold text-slate-900">
                    {money(total)} <span className="text-sm font-normal text-slate-500">from {orders} {orders === 1 ? "order" : "orders"}</span>
                  </p>
                  <ColumnChart title="Sales" columns={columns} format={money} dimmed={trend.isPlaceholderData} />
                </>
              )}
            </CardBody>
          </Card>
          <Card>
            <CardHeader title="Where they ordered" />
            <CardBody className={cn("transition-opacity", channels.isPlaceholderData && "opacity-55")}>
              {channels.isLoading ? <Skeleton className="h-56" /> : <BarList bars={bars} format={money} />}
            </CardBody>
          </Card>
        </div>
      )}
    </section>
  );
}
