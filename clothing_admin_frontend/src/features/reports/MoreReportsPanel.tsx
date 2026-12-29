import { useQuery } from "@tanstack/react-query";
import { useState } from "react";

import { genericReportsApi, type Row } from "@/api/services/reports";
import { Alert } from "@/components/ui/Alert";
import { Figure, Figures } from "@/components/ui/Figures";
import { Skeleton } from "@/components/ui/Skeleton";
import { Tabs } from "@/components/ui/Tabs";
import { PERMISSIONS } from "@/constants/permissions";
import { Can } from "@/permissions/Can";
import { friendlyErrorMessage } from "@/utils/apiError";
import { formatMoney, formatNumber } from "@/utils/format";
import { DEFAULT_PERIOD, FilterRow, PeriodFilter, periodToParams, type ReportPeriod } from "./shared/PeriodFilter";
import { ReportCard } from "./shared/ReportCard";
import { figureText, ReportTable } from "./shared/ReportTable";
import { OneReport, type ReportParams, type ReportView } from "./shared/ReportViews";

const REASONS: ReportView = {
  key: "return-reasons",
  label: "Returns",
  title: "Why pieces came back",
  load: genericReportsApi.returnReasons,
  columns: [{ key: "reason_name", label: "Reason" }, { key: "count", label: "Returns", kind: "count" }, { key: "units", label: "Pieces", kind: "count" }, { key: "percentage", label: "Share", kind: "percent" }, { key: "value", label: "Refunded", kind: "money", bar: true }],
  sort: "-value",
  empty: "Nothing came back in these days",
};
const PAYMENTS: ReportView = {
  key: "payments",
  label: "Payments",
  title: "Each way to pay",
  load: genericReportsApi.payments,
  columns: [{ key: "payment_method_name", label: "Way to pay" }, { key: "transactions", label: "Payments", kind: "count" }, { key: "amount", label: "Received", kind: "money" }, { key: "refunds", label: "Given back", kind: "money", quiet: true }, { key: "net_amount", label: "Kept", kind: "money", bar: true }],
  sort: "-net_amount",
  empty: "No payments in these days",
  file: { path: "/reports/payments/", name: "payments" },
};
const EMPLOYEES: ReportView = {
  key: "employees",
  label: "Staff",
  title: "Sales by each employee",
  description: "Only people whose login is linked to an employee are counted.",
  load: genericReportsApi.employeeSales,
  columns: [{ key: "employee_name", label: "Employee" }, { key: "orders", label: "Orders", kind: "count" }, { key: "average_order", label: "Average order", kind: "money" }, { key: "returns", label: "Refunded", kind: "money", quiet: true }, { key: "sales", label: "Charged", kind: "money", bar: true }],
  sort: "-sales",
  empty: "No employee made a sale in these days",
};
const PROMOTIONS: ReportView = {
  key: "promotions",
  label: "Promotions",
  title: "Each promotion",
  load: genericReportsApi.promotions,
  columns: [{ key: "promotion_name", label: "Promotion" }, { key: "uses", label: "Used", kind: "count" }, { key: "customers", label: "Customers", kind: "count" }, { key: "discount_given", label: "Discount given", kind: "money" }, { key: "sales_generated", label: "Sales with it", kind: "money", bar: true }],
  sort: "-sales_generated",
  empty: "No promotion was used in these days",
};
const COUPONS: ReportView = {
  key: "coupons",
  label: "Coupons",
  title: "Each coupon",
  load: genericReportsApi.coupons,
  columns: [{ key: "coupon_code", label: "Code" }, { key: "uses", label: "Used", kind: "count" }, { key: "customers", label: "Customers", kind: "count" }, { key: "discount", label: "Discount given", kind: "money" }, { key: "sales", label: "Sales with it", kind: "money", bar: true }],
  sort: "-sales",
  empty: "No coupon was used in these days",
};
const BRANCHES: ReportView = {
  key: "branches",
  label: "Branches",
  title: "Each branch",
  load: genericReportsApi.branchPerformance,
  columns: [
    { key: "branch_name", label: "Branch" },
    { key: "orders", label: "Orders", kind: "count" },
    { key: "customers", label: "Customers", kind: "count" },
    { key: "returns", label: "Refunded", kind: "money", quiet: true },
    { key: "expenses", label: "Expenses", kind: "money" },
    { key: "inventory_value", label: "Stock, at cost", kind: "money" },
    { key: "profit", label: "Profit", kind: "money" },
    { key: "sales", label: "Charged", kind: "money", bar: true },
  ],
  sort: "-sales",
  empty: "No branches yet",
};

const CHOICES = [
  { key: "returns", label: "Returns", permission: PERMISSIONS.reportsReturns },
  { key: "payments", label: "Payments", permission: PERMISSIONS.reportsPayments },
  { key: "employees", label: "Staff", permission: PERMISSIONS.reportsEmployees },
  { key: "promotions", label: "Promotions", permission: PERMISSIONS.reportsPromotions },
  { key: "coupons", label: "Coupons", permission: PERMISSIONS.reportsPromotions },
  { key: "loyalty", label: "Loyalty", permission: PERMISSIONS.reportsLoyalty },
  { key: "branches", label: "Branches", permission: PERMISSIONS.reportsBranches },
];

export function MoreReportsPanel() {
  const [key, setKey] = useState("returns");
  const [period, setPeriod] = useState<ReportPeriod>(DEFAULT_PERIOD);
  const params = periodToParams(period);
  const { permission } = CHOICES.find((c) => c.key === key)!;
  const show = (view: ReportView) => <OneReport key={view.key} view={view} params={params} permission={permission.export} />;

  return (
    <div className="flex flex-col gap-5">
      <Tabs inner items={CHOICES.map((c) => ({ key: c.key, label: c.label }))} active={key} onChange={setKey} />
      <FilterRow>
        <PeriodFilter value={period} onChange={setPeriod} />
      </FilterRow>
      <Can code={permission.view} fallback={<p className="text-sm text-slate-500">You don&rsquo;t have access to this report.</p>}>
        {key === "returns" && (
          <>
            <Few
              name="returns"
              params={params}
              load={genericReportsApi.returnsSummary}
              figures={(d) => [
                { label: "Returns", value: formatNumber(Number(d.return_orders ?? 0)) },
                { label: "Pieces", value: formatNumber(Number(d.returned_units ?? 0)) },
                { label: "Refunded", value: formatMoney(Number(d.refund_amount ?? 0)), note: `${figureText("percent", d.return_rate_percent ?? 0)} of what was sold` },
              ]}
            />
            {show(REASONS)}
          </>
        )}
        {key === "payments" && (
          <>
            <Few
              name="reconciliation"
              params={params}
              load={genericReportsApi.paymentReconciliation}
              figures={(d) => {
                const gap = Number(d.difference ?? 0);
                return [
                  { label: "Charged to customers", value: formatMoney(Number(d.sales_total ?? 0)) },
                  { label: "Received", value: formatMoney(Number(d.actual_net ?? 0)), note: Number(d.refund_total) ? `After ${formatMoney(Number(d.refund_total))} given back` : undefined },
                  { label: gap > 0 ? "Received too much" : "Not received yet", value: formatMoney(Math.abs(gap)), note: gap ? undefined : "Everything is paid" },
                ];
              }}
            />
            {show(PAYMENTS)}
          </>
        )}
        {key === "employees" && show(EMPLOYEES)}
        {key === "promotions" && show(PROMOTIONS)}
        {key === "coupons" && show(COUPONS)}
        {key === "branches" && show(BRANCHES)}
        {key === "loyalty" && <Loyalty params={params} />}
      </Can>
    </div>
  );
}

function Few({ name, params, load, figures }: { name: string; params: ReportParams; load: (params: ReportParams) => Promise<Row>; figures: (data: Row) => { label: string; value: string; note?: string }[] }) {
  const { data, error } = useQuery({ queryKey: ["report", name, params], queryFn: () => load(params) });
  if (error) return <Alert variant="danger">{friendlyErrorMessage(error)}</Alert>;
  if (!data) return <Skeleton className="h-24" />;
  return (
    <Figures className="sm:grid-cols-3">
      {figures(data).map((f) => (
        <Figure key={f.label} {...f} />
      ))}
    </Figures>
  );
}

function Loyalty({ params }: { params: ReportParams }) {
  const { data, error } = useQuery({ queryKey: ["report", "loyalty", params], queryFn: () => genericReportsApi.loyalty(params) });
  if (error) return <Alert variant="danger">{friendlyErrorMessage(error)}</Alert>;
  if (!data) return <Skeleton className="h-72" />;
  const n = (key: string) => formatNumber(Number(data[key] ?? 0));
  return (
    <>
      <Figures className="lg:grid-cols-4">
        <Figure label="Members" value={n("loyalty_members")} />
        <Figure label="Points given" value={n("points_earned")} />
        <Figure label="Points used" value={n("points_redeemed")} note={Number(data.points_expired) ? `${n("points_expired")} ran out` : undefined} />
        <Figure label="Points still held" value={n("outstanding_points")} />
      </Figures>
      <ReportCard title="Members with the most points">
        <ReportTable
          rows={data.top_loyalty_customers as unknown as Row[]}
          columns={[{ key: "customer_name", label: "Customer" }, { key: "lifetime_points_earned", label: "Earned so far", kind: "count" }, { key: "points_balance", label: "Has now", kind: "count", bar: true }]}
          sort="-points_balance"
          empty="No members with points yet"
        />
      </ReportCard>
    </>
  );
}
