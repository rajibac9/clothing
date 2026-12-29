import { useQuery } from "@tanstack/react-query";
import { Check, ChevronRight } from "lucide-react";
import { Link } from "react-router-dom";

import { shopCashApi } from "@/api/services/cash";
import { expensesApi } from "@/api/services/expenses";
import { inventoryApi } from "@/api/services/inventory";
import { salesApi } from "@/api/services/sales";
import { settingsApi } from "@/api/services/settings";
import { Card, CardHeader } from "@/components/ui/Card";
import { Skeleton } from "@/components/ui/Skeleton";
import { PERMISSIONS } from "@/constants/permissions";
import { useOrderCounts } from "@/hooks/useOrderCounts";
import { useCan } from "@/permissions/useCan";
import { cn } from "@/utils/cn";
import { formatMoney, formatNumber, formatRelative } from "@/utils/format";

interface Job {
  key: string;
  n: number;
  /** Written after the number. */
  one: string;
  many: string;
  why: string;
  to: string;
  /** A shopper or money is waiting on it. */
  urgent?: boolean;
}

/** What somebody has to do now, most pressing first. Each line opens the list
 * it counted, so the number here and the rows there are the same. */
export function NeedsDoing({ currency }: { currency: string }) {
  const { can } = useCan();
  const orders = useOrderCounts();
  const count = async (list: Promise<{ count: number }>) => (await list).count;

  const drafts = useQuery({ queryKey: ["sales-orders", "count", "draft"], queryFn: () => count(salesApi.list({ status: "draft", page_size: 1 })), enabled: can(PERMISSIONS.order.view) });
  const expenses = useQuery({ queryKey: ["expenses", "count", "submitted"], queryFn: () => count(expensesApi.list({ status: "submitted", page_size: 1 })), enabled: can(PERMISSIONS.expense.view) });
  const low = useQuery({ queryKey: ["inventory-balances", "count", "low"], queryFn: () => count(inventoryApi.listBalances({ low_stock: "true", page_size: 1 })), enabled: can(PERMISSIONS.inventoryStock.view) });
  const cash = useQuery({ queryKey: ["courier-cash", "summary"], queryFn: shopCashApi.summary, enabled: can(PERMISSIONS.payment.view) });
  const setup = useQuery({ queryKey: ["settings", "onboarding"], queryFn: settingsApi.onboarding.get, enabled: can(PERMISSIONS.setting.view) });
  const missing = setup.data && !setup.data.setup_complete ? Object.values(setup.data.items).filter((i) => i.required && !i.complete).length : 0;
  const held = cash.data?.with_courier;

  const jobs: Job[] = [
    { key: "call", n: orders.waiting ?? 0, one: "website order to call", many: "website orders to call", why: "The pieces are kept for one day, then go back on sale.", to: "/app/ecommerce/orders", urgent: true },
    { key: "send", n: orders.to_send ?? 0, one: "order to send", many: "orders to send", why: "Confirmed, and not with the courier yet.", to: "/app/ecommerce/orders?tab=send", urgent: true },
    { key: "back", n: orders.to_return ?? 0, one: "shopper to pay back", many: "shoppers to pay back", why: "They paid, then the order was cancelled.", to: "/app/ecommerce/orders?tab=back", urgent: true },
    { key: "expenses", n: expenses.data ?? 0, one: "expense to approve", many: "expenses to approve", why: "It is not in the books until somebody does.", to: "/app/expenses?status=submitted" },
    { key: "drafts", n: drafts.data ?? 0, one: "unfinished sales order", many: "unfinished sales orders", why: "A draft keeps no stock.", to: "/app/sales?status=draft" },
    { key: "low", n: low.data ?? 0, one: "size running out", many: "sizes running out", why: "At or below the level you set to reorder.", to: "/app/inventory?low=1" },
    { key: "setup", n: missing, one: "setting to finish", many: "settings to finish", why: "Bills and reports need it.", to: "/app/settings" },
  ].filter((j) => j.n > 0);
  const loading = [drafts, expenses, low, cash, setup].some((q) => q.isLoading) || (can(PERMISSIONS.order.view) && orders.waiting === undefined);

  return (
    <Card className="flex flex-col">
      <CardHeader title="Needs doing" />
      {loading ? (
        <div className="flex flex-col gap-3 p-5">
          {[1, 2, 3].map((i) => (
            <Skeleton key={i} className="h-9" />
          ))}
        </div>
      ) : (
        <ul className="divide-y divide-slate-100 border-t border-slate-100">
          {jobs.map((j) => (
            <li key={j.key}>
              <Link to={j.to} className="group flex items-center gap-3 px-4 py-3 transition-colors hover:bg-slate-50 focus-visible:-outline-offset-2 sm:px-5">
                <span className={cn("min-w-9 rounded-lg px-2 py-1.5 text-center text-sm font-semibold tabular-nums", j.urgent ? "bg-warning-100 text-warning-800" : "bg-slate-100 text-slate-700")}>
                  {formatNumber(j.n)}
                </span>
                <span className="min-w-0 flex-1">
                  <span className="block text-sm font-semibold text-slate-900 first-letter:uppercase">{j.n === 1 ? j.one : j.many}</span>
                  <span className="block text-[13px] text-slate-500">{j.why}</span>
                </span>
                <ChevronRight aria-hidden className="h-4 w-4 text-slate-400 transition-transform group-hover:translate-x-0.5" />
              </Link>
            </li>
          ))}
          {jobs.length === 0 && (
            <li className="flex items-center gap-3 px-4 py-6 text-sm text-slate-600 sm:px-5">
              <Check className="h-5 w-5 text-success-500" /> Nothing is waiting.
            </li>
          )}
          {held && held.parcels > 0 && (
            <li>
              <Link to="/app/ecommerce/cash" className="group flex items-center gap-3 px-4 py-3 transition-colors hover:bg-slate-50 focus-visible:-outline-offset-2 sm:px-5">
                <span className="min-w-0 flex-1">
                  <span className="block text-sm font-semibold text-slate-900">{formatMoney(held.amount, currency)} is with the courier</span>
                  <span className="block text-[13px] text-slate-500">
                    {held.parcels} {held.parcels === 1 ? "parcel" : "parcels"}
                    {held.since && `, the oldest delivered ${formatRelative(held.since)}`}
                  </span>
                </span>
                <ChevronRight aria-hidden className="h-4 w-4 text-slate-400 transition-transform group-hover:translate-x-0.5" />
              </Link>
            </li>
          )}
        </ul>
      )}
    </Card>
  );
}
