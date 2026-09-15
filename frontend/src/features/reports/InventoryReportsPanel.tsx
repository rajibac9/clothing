import { useQuery } from "@tanstack/react-query";
import { useState } from "react";

import { inventoryReportsApi } from "@/api/services/reports";
import type { Row } from "@/api/services/reports";
import { Card, CardBody, CardHeader } from "@/components/ui/Card";
import { Tabs } from "@/components/ui/Tabs";
import { Skeleton } from "@/components/ui/Skeleton";
import { Alert } from "@/components/ui/Alert";
import { EmptyState } from "@/components/ui/EmptyState";
import { friendlyErrorMessage } from "@/utils/apiError";
import { ReportStatGrid, ReportTable } from "./shared/ReportViews";

export function InventoryReportsPanel() {
  const [sub, setSub] = useState("dashboard");

  const dashboard = useQuery({ queryKey: ["reports-inventory-dashboard"], queryFn: () => inventoryReportsApi.dashboard() });
  const lowStock = useQuery({ queryKey: ["reports-inventory-low-stock"], queryFn: () => inventoryReportsApi.lowStock(), enabled: sub === "low-stock" });
  const outOfStock = useQuery({ queryKey: ["reports-inventory-out-of-stock"], queryFn: () => inventoryReportsApi.outOfStock(), enabled: sub === "out-of-stock" });
  const movements = useQuery({ queryKey: ["reports-inventory-movements"], queryFn: () => inventoryReportsApi.movements(), enabled: sub === "movements" });
  const turnover = useQuery({ queryKey: ["reports-inventory-turnover"], queryFn: () => inventoryReportsApi.turnover(), enabled: sub === "turnover" });
  const aging = useQuery({ queryKey: ["reports-inventory-aging"], queryFn: () => inventoryReportsApi.aging(), enabled: sub === "aging" });

  return (
    <div className="flex flex-col gap-4">
      <Card>
        <CardHeader title="Inventory Dashboard" />
        <CardBody><ReportStatGrid data={dashboard.data} isLoading={dashboard.isLoading} error={dashboard.error} /></CardBody>
      </Card>

      <Tabs
        items={[
          { key: "low-stock", label: "Low Stock" },
          { key: "out-of-stock", label: "Out of Stock" },
          { key: "movements", label: "Stock Movements" },
          { key: "turnover", label: "Turnover" },
          { key: "aging", label: "Aging" },
        ]}
        active={sub}
        onChange={setSub}
      />

      <Card>
        <CardBody>
          {sub === "low-stock" && <ReportTable data={lowStock.data} isLoading={lowStock.isLoading} error={lowStock.error} emptyTitle="Nothing is low on stock" />}
          {sub === "out-of-stock" && <ReportTable data={outOfStock.data} isLoading={outOfStock.isLoading} error={outOfStock.error} emptyTitle="Nothing is out of stock" />}
          {sub === "movements" && <ReportTable data={movements.data} isLoading={movements.isLoading} error={movements.error} />}
          {sub === "turnover" && <ReportStatGrid data={turnover.data} isLoading={turnover.isLoading} error={turnover.error} />}
          {sub === "aging" && <AgingBuckets data={aging.data} isLoading={aging.isLoading} error={aging.error} />}
        </CardBody>
      </Card>
    </div>
  );
}

/** inventory_aging_report groups rows into fixed age buckets (0-30,
 * 31-60, 61-90, 91-180, 180+, unknown) rather than one flat list -- shown
 * as one small table per bucket rather than forced into a single table
 * with a bucket column that isn't really there in the source data. */
function AgingBuckets({ data, isLoading, error }: { data: Record<string, Row[]> | undefined; isLoading: boolean; error?: unknown }) {
  if (isLoading) return <Skeleton className="h-40" />;
  if (error) return <Alert variant="danger">{friendlyErrorMessage(error)}</Alert>;
  if (!data) return null;
  const buckets = Object.entries(data).filter(([, rows]) => rows.length > 0);
  if (!buckets.length) return <EmptyState title="No aged inventory to show" />;

  return (
    <div className="flex flex-col gap-6">
      {buckets.map(([bucket, rows]) => (
        <div key={bucket}>
          <p className="mb-2 text-sm font-semibold text-slate-700">{bucket === "unknown" ? "Unknown Age" : `${bucket} days`} ({rows.length})</p>
          <ReportTable data={rows} isLoading={false} />
        </div>
      ))}
    </div>
  );
}
