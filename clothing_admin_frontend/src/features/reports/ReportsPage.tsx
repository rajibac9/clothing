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

/** Every figure here is added up by the server; the page only shows it. */
export function ReportsPage() {
  const [tab, setTab] = useUrlState("tab", "sales", "list");

  return (
    <div className="flex flex-col gap-4">
      <PageHeader title="Reports" description="What sold, what is left, and what it earned." />
      <Tabs
        items={[
          { key: "sales", label: "Sales" },
          { key: "inventory", label: "Stock" },
          { key: "purchases", label: "Buying" },
          { key: "customers", label: "Customers" },
          { key: "financial", label: "Money" },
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
  return <p className="text-sm text-slate-500">You don't have access to this report.</p>;
}
