
import { PageHeader } from "@/components/layout/PageHeader";
import { Tabs } from "@/components/ui/Tabs";
import { Can } from "@/permissions/Can";
import { PERMISSIONS } from "@/constants/permissions";
import { useUrlState } from "@/hooks/useUrlState";
import { CustomerReportsPanel } from "./CustomerReportsPanel";
import { FinancialReportsPanel } from "./FinancialReportsPanel";
import { InventoryReportsPanel } from "./InventoryReportsPanel";
import { MoreReportsPanel } from "./MoreReportsPanel";
import { PurchaseReportsPanel } from "./PurchaseReportsPanel";
import { SalesReportsPanel } from "./SalesReportsPanel";

/**
 * Reports Center (spec sections 33-35). Every category the backend
 * exposes under /api/v1/reports/ is reachable here -- Sales, Inventory,
 * Purchases, and Customers get their own real, filterable sub-report
 * tabs; Financial reports stay behind their own dedicated permission
 * (spec section 66's "kept separate, sensitive" resource); everything
 * else (Returns, Payments, Employees, Promotions, Loyalty, Branches)
 * lives under "More", each hitting its own real backend endpoint
 * through one shared generic renderer rather than a bespoke screen per
 * category. Every figure shown is backend-aggregated (spec section
 * 69) -- nothing here re-derives a total from raw rows.
 */
export function ReportsPage() {
  const [tab, setTab] = useUrlState("tab", "sales", "list");

  return (
    <div className="flex flex-col gap-4">
      <PageHeader title="Reports" description="What sold, what is left, and what it earned." />
      <Tabs
        items={[
          { key: "sales", label: "Sales" },
          { key: "inventory", label: "Inventory" },
          { key: "purchases", label: "Purchases" },
          { key: "customers", label: "Customers" },
          { key: "financial", label: "Financial" },
          { key: "more", label: "More" },
        ]}
        active={tab}
        onChange={setTab}
      />

      {tab === "sales" && <Can code={PERMISSIONS.reportsSales.view} fallback={<NoAccess />}><SalesReportsPanel /></Can>}
      {tab === "inventory" && <Can code={PERMISSIONS.reportsInventory.view} fallback={<NoAccess />}><InventoryReportsPanel /></Can>}
      {tab === "purchases" && <Can code={PERMISSIONS.reportsPurchases.view} fallback={<NoAccess />}><PurchaseReportsPanel /></Can>}
      {tab === "customers" && <Can code={PERMISSIONS.reportsCustomers.view} fallback={<NoAccess />}><CustomerReportsPanel /></Can>}
      {tab === "financial" && <FinancialReportsPanel />}
      {tab === "more" && <MoreReportsPanel />}
    </div>
  );
}

function NoAccess() {
  return <p className="text-sm text-slate-500">You don't have access to this report category.</p>;
}
