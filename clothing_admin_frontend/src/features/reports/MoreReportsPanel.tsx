import { useQuery } from "@tanstack/react-query";
import { useState } from "react";

import { genericReportsApi } from "@/api/services/reports";
import type { Row } from "@/api/services/reports";
import { Card, CardBody, CardHeader } from "@/components/ui/Card";
import { Select } from "@/components/ui/Field";
import { Can } from "@/permissions/Can";
import { PERMISSIONS } from "@/constants/permissions";
import { DEFAULT_PERIOD, PeriodFilter, periodToParams, type ReportPeriod } from "./shared/PeriodFilter";
import { ReportStatGrid, ReportTable } from "./shared/ReportViews";

const CATEGORIES = [
  { value: "returns", label: "Returns", permission: PERMISSIONS.reportsReturns.view },
  { value: "return-reasons", label: "Return Reasons", permission: PERMISSIONS.reportsReturns.view },
  { value: "payments", label: "Payments", permission: PERMISSIONS.reportsPayments.view },
  { value: "reconciliation", label: "Payment Reconciliation", permission: PERMISSIONS.reportsPayments.view },
  { value: "employees", label: "Employee Sales", permission: PERMISSIONS.reportsEmployees.view },
  { value: "promotions", label: "Promotions", permission: PERMISSIONS.reportsPromotions.view },
  { value: "coupons", label: "Coupons", permission: PERMISSIONS.reportsPromotions.view },
  { value: "loyalty", label: "Loyalty", permission: PERMISSIONS.reportsLoyalty.view },
  { value: "branches", label: "Branch Performance", permission: PERMISSIONS.reportsBranches.view },
] as const;

/** The remaining report categories, each real and backend-connected,
 * sharing one generic stat-grid/table renderer rather than nine bespoke
 * screens -- every value still comes straight from that category's own
 * selector in apps.reports (see api/services/reports.ts's own
 * genericReportsApi). */
export function MoreReportsPanel() {
  const [category, setCategory] = useState<(typeof CATEGORIES)[number]["value"]>("returns");
  const [period, setPeriod] = useState<ReportPeriod>(DEFAULT_PERIOD);
  const params = periodToParams(period);

  const isListShaped = (["return-reasons", "payments", "employees", "promotions", "coupons", "branches"] as const).includes(
    category as "return-reasons" | "payments" | "employees" | "promotions" | "coupons" | "branches",
  );

  const dictQuery = useQuery({
    queryKey: ["reports-more-dict", category, params],
    queryFn: (): Promise<Row> => {
      if (category === "returns") return genericReportsApi.returnsSummary(params);
      if (category === "reconciliation") return genericReportsApi.paymentReconciliation(params);
      return genericReportsApi.loyalty(params);
    },
    enabled: !isListShaped,
  });

  const listQuery = useQuery({
    queryKey: ["reports-more-list", category, params],
    queryFn: (): Promise<Row[]> => {
      if (category === "return-reasons") return genericReportsApi.returnReasons(params);
      if (category === "payments") return genericReportsApi.payments(params);
      if (category === "employees") return genericReportsApi.employeeSales(params);
      if (category === "promotions") return genericReportsApi.promotions(params);
      if (category === "coupons") return genericReportsApi.coupons(params);
      return genericReportsApi.branchPerformance(params);
    },
    enabled: isListShaped,
  });

  const active = CATEGORIES.find((c) => c.value === category)!;

  return (
    <div className="flex flex-col gap-4">
      <div className="flex flex-wrap items-end gap-3">
        <Select label="Report" options={CATEGORIES.map((c) => ({ value: c.value, label: c.label }))} value={category} onChange={(e) => setCategory(e.target.value as typeof category)} className="w-56" />
        <PeriodFilter value={period} onChange={setPeriod} />
      </div>

      <Can code={active.permission} fallback={<p className="text-sm text-slate-500">You don't have access to this report.</p>}>
        <Card>
          <CardHeader title={active.label} />
          <CardBody>
            {isListShaped ? (
              <ReportTable data={listQuery.data} isLoading={listQuery.isLoading} error={listQuery.error} />
            ) : (
              <ReportStatGrid data={dictQuery.data} isLoading={dictQuery.isLoading} error={dictQuery.error} />
            )}
          </CardBody>
        </Card>
      </Can>
    </div>
  );
}
