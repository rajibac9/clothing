import { useQuery } from "@tanstack/react-query";
import { format, parseISO } from "date-fns";
import { Check, Plus } from "lucide-react";
import { Link, useNavigate } from "react-router-dom";

import { platformApi } from "@/api/services/platform";
import { ColumnChart } from "@/components/charts/ColumnChart";
import { FullPageSpinner } from "@/components/layout/FullPageSpinner";
import { PageHeader } from "@/components/layout/PageHeader";
import { ShopMark } from "@/components/shop/ShopMark";
import { Button } from "@/components/ui/Button";
import { Card, CardBody, CardHeader } from "@/components/ui/Card";
import { Figure, Figures } from "@/components/ui/Figures";
import type { PlatformOverview } from "@/types/platform";
import { cn } from "@/utils/cn";
import { formatMoney, formatNumber, formatRelative } from "@/utils/format";

import { Events } from "./Events";
import { jobsOf } from "./jobs";

const plural = (n: number, one: string, many = `${one}s`) => `${formatNumber(n)} ${n === 1 ? one : many}`;

/** All shops at a glance: which need help first, then how the platform is doing. */
export function OverviewPage() {
  const navigate = useNavigate();
  const { data } = useQuery({ queryKey: ["platform-overview"], queryFn: platformApi.overview });
  if (!data) return <FullPageSpinner />;
  return (
    <div className="flex flex-col gap-5">
      <PageHeader
        title="Overview"
        description={format(new Date(), "EEEE, MMMM d")}
        action={
          <Button onClick={() => navigate("/platform/shops/new")}>
            <Plus className="h-4 w-4" /> Add a shop
          </Button>
        }
      />
      <Numbers data={data} />
      <div className="grid items-start gap-5 lg:grid-cols-[minmax(0,1fr)_24rem]">
        <div className="flex min-w-0 flex-col gap-5">
          <Card>
            <CardHeader title="Sales of all shops" description="The last 30 days, delivery included" />
            <CardBody>
              <ColumnChart
                title="Sales of all shops"
                format={(n) => formatMoney(n)}
                columns={data.sales.days.map((d) => ({
                  key: d.day,
                  label: format(parseISO(d.day), "MMM d"),
                  name: format(parseISO(d.day), "EEEE, MMM d"),
                  value: Number(d.amount),
                  note: plural(d.orders, "order"),
                }))}
              />
            </CardBody>
          </Card>
          <Card>
            <CardHeader title="What we did" description="Every time one of us opens or changes a shop" />
            <Events events={data.events} withShop />
          </Card>
        </div>
        <div className="flex flex-col gap-5 max-lg:order-first">
          <NeedsHelp todo={data.todo} />
          <Card>
            <CardHeader title="Selling most" description="The last 30 days" />
            <CardBody>
              {data.best.length ? (
                <ol className="flex flex-col gap-3">
                  {data.best.map((b) => (
                    <li key={b.shop} className="flex items-center gap-3 text-sm">
                      <ShopMark name={b.shop_name} />
                      <Link to={`/platform/shops/${b.shop}`} className="min-w-0 flex-1 truncate font-medium text-slate-900 hover:underline">
                        {b.shop_name}
                      </Link>
                      <span className="tabular-nums text-slate-900">{formatMoney(b.amount)}</span>
                    </li>
                  ))}
                </ol>
              ) : (
                <p className="text-sm text-slate-500">No shop has sold anything yet.</p>
              )}
            </CardBody>
          </Card>
        </div>
      </div>
    </div>
  );
}

function NeedsHelp({ todo }: { todo: PlatformOverview["todo"] }) {
  const jobs = jobsOf(todo);
  return (
    <Card>
      <CardHeader title="Needs doing" />
      <ul className="divide-y divide-slate-100 border-t border-slate-100">
        {jobs.map((j) => (
          <li key={j.key} className="flex gap-3 px-4 py-3 sm:px-5">
            <span className={cn("h-fit min-w-9 rounded-lg px-2 py-1.5 text-center text-sm font-semibold tabular-nums", j.urgent ? "bg-warning-100 text-warning-800" : "bg-slate-100 text-slate-700")}>
              {formatNumber(j.n)}
            </span>
            <div className="min-w-0 flex-1">
              <p className="text-sm font-semibold text-slate-900 first-letter:uppercase">{j.what}</p>
              <p className="text-[13px] text-slate-500">{j.why}</p>
              <ul className="mt-1.5 flex flex-col gap-1 text-sm">
                {j.shops.slice(0, 4).map((s) => (
                  <li key={s.key} className="flex flex-col">
                    <Link to={s.to} className="min-w-0 truncate font-medium text-brand-600 hover:underline">
                      {s.name}
                    </Link>
                    <span className="text-[13px] text-slate-500">{s.note}</span>
                  </li>
                ))}
                {j.shops.length > 4 && <li className="text-[13px] text-slate-500">and {j.shops.length - 4} more</li>}
              </ul>
            </div>
          </li>
        ))}
        {jobs.length === 0 && (
          <li className="flex items-center gap-3 px-4 py-6 text-sm text-slate-600 sm:px-5">
            <Check className="h-5 w-5 text-success-500" /> No shop needs you now.
          </li>
        )}
      </ul>
    </Card>
  );
}

function Numbers({ data }: { data: PlatformOverview }) {
  const { shops, sales, money } = data;
  const working = (shops.active ?? 0) + (shops.trial ?? 0);
  const before = Number(sales.before);
  const growth = before ? Math.round(((Number(sales.amount) - before) / before) * 100) : null;
  return (
    <Figures className="lg:grid-cols-4">
      <Figure
        label="Sold in 30 days"
        value={formatMoney(sales.amount)}
        note={growth === null ? plural(sales.orders, "order") : `${growth >= 0 ? "+" : "−"}${Math.abs(growth)}% on the 30 days before`}
        tone={growth === null ? undefined : growth >= 0 ? "good" : "bad"}
      />
      <Figure
        label="Shops working"
        value={formatNumber(working)}
        note={[`${shops.trial ?? 0} on trial`, shops.suspended && `${shops.suspended} paused`, data.new_shops && `${data.new_shops} new`].filter(Boolean).join(", ")}
        to="/platform/shops"
      />
      <Figure
        label="Couriers owe us"
        value={formatMoney(money.with_couriers)}
        note={money.parcels ? `${plural(money.parcels, "parcel")}${money.since ? `, the oldest delivered ${formatRelative(money.since)}` : ""}` : "Nothing is out"}
        to="/platform/courier-money?tab=enter"
      />
      <Figure label="We owe the shops" value={formatMoney(money.to_pay)} note={Number(money.to_pay) > 0 ? "Received from couriers, not passed on yet" : "Every shop has been paid"} to="/platform/courier-money" />
    </Figures>
  );
}
