import { useQuery } from "@tanstack/react-query";
import {
  BadgePercent,
  Banknote,
  BarChart3,
  Boxes,
  Receipt,
  ShoppingCart,
  Truck,
  Users,
  Wallet,
} from "lucide-react";

import { reportsApi } from "@/api/services/reports";
import { Card, CardBody, CardHeader } from "@/components/ui/Card";
import { PageHeader } from "@/components/layout/PageHeader";
import { Skeleton } from "@/components/ui/Skeleton";
import { formatMoney, formatNumber } from "@/utils/format";
import { useTenant } from "@/app/providers/TenantProvider";

const CATEGORIES = [
  { icon: ShoppingCart, label: "Sales" },
  { icon: Truck, label: "Purchases" },
  { icon: Boxes, label: "Inventory" },
  { icon: Users, label: "Customers" },
  { icon: Truck, label: "Suppliers" },
  { icon: Receipt, label: "Expenses" },
  { icon: BarChart3, label: "Profit & Loss" },
  { icon: Wallet, label: "Balance Sheet" },
  { icon: Banknote, label: "Cash Flow" },
  { icon: BadgePercent, label: "Tax" },
];

/**
 * Reports center (spec section 33). Every category the backend exposes
 * under /api/v1/reports/ is listed here; "Sales" is wired end-to-end as
 * the reference implementation (this phase's full-depth commitment was
 * Products/Inventory/Settings -- see docs/frontend/FRONTEND_ARCHITECTURE.md
 * for what's scaffolded vs. deep). Every other category's backend report
 * already exists and returns real, backend-aggregated data (never
 * recomputed in the browser, spec section 69) -- it just doesn't have its
 * own dedicated screen yet.
 */
export function ReportsPage() {
  const { tenant } = useTenant();
  const currency = tenant?.currency ?? "NPR";

  const { data, isLoading } = useQuery({ queryKey: ["reports", "sales-summary"], queryFn: reportsApi.salesSummary });

  return (
    <div className="flex flex-col gap-6">
      <PageHeader title="Reports" description="Backend-aggregated reports across every part of your business." />

      <Card>
        <CardHeader title="Sales Summary" description={data ? `${data.period.from} to ${data.period.to}` : undefined} />
        <CardBody>
          {isLoading ? (
            <Skeleton className="h-20" />
          ) : data ? (
            <div className="grid grid-cols-2 gap-4 sm:grid-cols-4">
              <Stat label="Gross Sales" value={formatMoney(data.gross_sales, currency)} />
              <Stat label="Discounts" value={formatMoney(data.discounts, currency)} />
              <Stat label="Net Sales" value={formatMoney(data.net_sales, currency)} />
              <Stat label="Orders" value={formatNumber(data.order_count ?? 0)} />
            </div>
          ) : null}
        </CardBody>
      </Card>

      <div>
        <h2 className="mb-2 text-sm font-medium text-slate-500">All Report Categories</h2>
        <div className="grid grid-cols-2 gap-3 sm:grid-cols-3 lg:grid-cols-5">
          {CATEGORIES.map(({ icon: Icon, label }) => (
            <div key={label} className="flex flex-col items-center gap-2 rounded-xl border border-slate-200 bg-white p-4 text-center">
              <Icon className="h-5 w-5 text-brand-600" />
              <span className="text-sm font-medium text-slate-700">{label}</span>
            </div>
          ))}
        </div>
      </div>
    </div>
  );
}

function Stat({ label, value }: { label: string; value: string }) {
  return (
    <div>
      <p className="text-xs uppercase tracking-wide text-slate-400">{label}</p>
      <p className="text-lg font-semibold text-slate-900">{value}</p>
    </div>
  );
}
