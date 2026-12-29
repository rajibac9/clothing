
import { PageHeader } from "@/components/layout/PageHeader";
import { Tabs } from "@/components/ui/Tabs";
import { Can } from "@/permissions/Can";
import { PERMISSIONS } from "@/constants/permissions";
import { useUrlState } from "@/hooks/useUrlState";
import { RolesPanel } from "./RolesPanel";
import { TeamPanel } from "./TeamPanel";

/** Role/permission administration (spec section 51's own "role-builder
 * UI") -- Roles (create a custom role, pick its permissions from the
 * real Phase 04 catalog) and Team (assign/remove those roles per
 * member) as one page, mirroring the Payments/Loyalty tabbed
 * precedent. */
export function RolesPage() {
  const [tab, setTab] = useUrlState("tab", "roles", "list");

  return (
    <div className="flex flex-col gap-4">
      <PageHeader title="Team and roles" description="Who works here, and what each of them can see and do." />
      <Tabs items={[{ key: "roles", label: "Roles" }, { key: "team", label: "Team" }]} active={tab} onChange={setTab} />

      {tab === "roles" && (
        <Can code={PERMISSIONS.role.view} fallback={<p className="text-sm text-slate-500">You don't have access to role management.</p>}>
          <RolesPanel />
        </Can>
      )}
      {tab === "team" && (
        <Can code={PERMISSIONS.membership.view} fallback={<p className="text-sm text-slate-500">You don't have access to team management.</p>}>
          <TeamPanel />
        </Can>
      )}
    </div>
  );
}
