
import { PageHeader } from "@/components/layout/PageHeader";
import { Tabs } from "@/components/ui/Tabs";
import { Can } from "@/permissions/Can";
import { PERMISSIONS } from "@/constants/permissions";
import { useUrlState } from "@/hooks/useUrlState";
import { LoyaltyAccountsPanel } from "./LoyaltyAccountsPanel";
import { LoyaltyProgramsPanel } from "./LoyaltyProgramsPanel";
import { LoyaltyTiersPanel } from "./LoyaltyTiersPanel";

/** Accounts/Programs/Tiers as one tabbed page rather than three sidebar
 * entries -- day-to-day work happens on Accounts (adjust/redeem/
 * suspend); Programs/Tiers are configuration a handful of users touch
 * rarely, matching the Payments/Methods/Providers precedent. */
export function LoyaltyPage() {
  const [tab, setTab] = useUrlState("tab", "accounts", "list");

  return (
    <div className="flex flex-col gap-4">
      <PageHeader title="Loyalty" description="Customer rewards, points, and tiers." />
      <Tabs items={[{ key: "accounts", label: "Accounts" }, { key: "programs", label: "Programs" }, { key: "tiers", label: "Tiers" }]} active={tab} onChange={setTab} />

      {tab === "accounts" && <LoyaltyAccountsPanel />}
      {tab === "programs" && (
        <Can code={PERMISSIONS.loyaltyProgram.view} fallback={<p className="text-sm text-slate-500">You don't have access to loyalty program configuration.</p>}>
          <LoyaltyProgramsPanel />
        </Can>
      )}
      {tab === "tiers" && (
        <Can code={PERMISSIONS.loyaltyTier.view} fallback={<p className="text-sm text-slate-500">You don't have access to loyalty tier configuration.</p>}>
          <LoyaltyTiersPanel />
        </Can>
      )}
    </div>
  );
}
