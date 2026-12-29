import { useQuery } from "@tanstack/react-query";

import { salesReportsApi } from "@/api/services/reports";
import { BarList } from "@/components/charts/BarList";
import { ColumnChart } from "@/components/charts/ColumnChart";
import { Alert } from "@/components/ui/Alert";
import { Card, CardBody, CardHeader } from "@/components/ui/Card";
import { Amount } from "@/components/ui/Figures";
import { Skeleton } from "@/components/ui/Skeleton";
import { useUrlState } from "@/hooks/useUrlState";
import { friendlyErrorMessage } from "@/utils/apiError";
import { cn } from "@/utils/cn";
import { formatMoney } from "@/utils/format";

import { RANGES, trendColumns, trendQuery, type TrendRow } from "./sales";

/** The choice of days lives in the address, so both cards below follow it. */
function useDays() {
  const [range, setRange] = useUrlState("days", "30");
  const chosen = RANGES.find((r) => r.key === range) ?? RANGES[1];
  return { ...chosen, setRange };
}

const orderCount = (n: number) => `${n} ${n === 1 ? "order" : "orders"}`;

export function SalesOverTime({ currency }: { currency: string }) {
  const { days, setRange } = useDays();
  const params = trendQuery(days);
  const money = (n: number) => formatMoney(n, currency);
  const trend = useQuery({ queryKey: ["dashboard", "trend", params], queryFn: () => salesReportsApi.trend(params), placeholderData: (before) => before });

  const rows = (trend.data ?? []) as unknown as TrendRow[];
  const columns = trendColumns(rows, days);
  const total = columns.reduce((sum, c) => sum + c.value, 0);
  const orders = rows.reduce((sum, r) => sum + r.orders, 0);

  return (
    <Card>
      <CardHeader title="Sales" description="What customers were charged, delivery included" action={<Days days={days} onChange={setRange} />} />
      <CardBody>
        {trend.error ? (
          <Alert variant="danger" title="Couldn't load the sales">
            {friendlyErrorMessage(trend.error)}
          </Alert>
        ) : trend.isLoading ? (
          <Skeleton className="h-72" />
        ) : (
          <>
            <p className="wide mb-4 text-3xl leading-none font-semibold text-slate-900">
              <Amount>{money(total)}</Amount> <span className="text-sm font-normal text-slate-500">from {orderCount(orders)}</span>
            </p>
            <ColumnChart title="Sales" columns={columns} format={money} dimmed={trend.isPlaceholderData} />
          </>
        )}
      </CardBody>
    </Card>
  );
}

/** Website, chat, till: where the orders of those days came from. */
export function WhereTheyOrdered({ currency }: { currency: string }) {
  const { days, label } = useDays();
  const params = trendQuery(days);
  const channels = useQuery({ queryKey: ["dashboard", "channels", params], queryFn: () => salesReportsApi.byChannel(params), placeholderData: (before) => before });
  const bars = (channels.data?.channels ?? [])
    .map((c) => ({ key: String(c.key), label: String(c.label), value: Number(c.sales), note: `${orderCount(Number(c.orders))}${Number(c.cancelled) ? `, ${c.cancelled} cancelled` : ""}` }))
    .sort((a, b) => b.value - a.value);

  return (
    <Card>
      <CardHeader title="Where they ordered" description={label} />
      <CardBody className={cn("transition-opacity", channels.isPlaceholderData && "opacity-55")}>
        {channels.error ? (
          <Alert variant="danger">{friendlyErrorMessage(channels.error)}</Alert>
        ) : channels.isLoading ? (
          <Skeleton className="h-40" />
        ) : (
          <BarList bars={bars} format={(n) => formatMoney(n, currency)} />
        )}
      </CardBody>
    </Card>
  );
}

function Days({ days, onChange }: { days: number; onChange: (key: string) => void }) {
  return (
    <div role="group" aria-label="Days shown" className="flex w-fit rounded-lg bg-slate-100 p-0.5">
      {RANGES.map((r) => (
        <button
          key={r.key}
          type="button"
          aria-pressed={r.days === days}
          onClick={() => onChange(r.key)}
          className={cn("rounded-md px-2.5 py-1 text-[13px]", r.days === days ? "bg-surface font-semibold text-slate-900 shadow-card" : "text-slate-500 hover:text-slate-900")}
        >
          {r.label}
        </button>
      ))}
    </div>
  );
}
