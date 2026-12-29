
import { PageHeader } from "@/components/layout/PageHeader";
import { Tabs } from "@/components/ui/Tabs";
import { Can } from "@/permissions/Can";
import { PERMISSIONS } from "@/constants/permissions";
import { useUrlState } from "@/hooks/useUrlState";
import { AccountsPanel } from "./AccountsPanel";
import { FiscalYearsPanel } from "./FiscalYearsPanel";
import { JournalEntriesPanel } from "./JournalEntriesPanel";
import { ReportsPanel } from "./ReportsPanel";

/**
 * Accounting interface (spec section 32): Chart of Accounts, Journal
 * Entries, Fiscal Years, and Financial Reports as one tabbed page.
 * Every number shown is computed by apps.accounting's own selectors --
 * no balance, total, or journal calculation is ever re-derived here.
 */
export function AccountingPage() {
  const [tab, setTab] = useUrlState("tab", "accounts", "list");

  return (
    <div className="flex flex-col gap-4">
      <PageHeader title="Accounting" description="Chart of accounts, journal entries, and financial reports." />
      <Tabs
        items={[
          { key: "accounts", label: "Chart of Accounts" },
          { key: "journals", label: "Journal Entries" },
          { key: "fiscal-years", label: "Fiscal Years" },
          { key: "reports", label: "Reports" },
        ]}
        active={tab}
        onChange={setTab}
      />

      {tab === "accounts" && (
        <Can code={PERMISSIONS.accountingAccount.view} fallback={<NoAccess />}>
          <AccountsPanel />
        </Can>
      )}
      {tab === "journals" && (
        <Can code={PERMISSIONS.accountingJournal.view} fallback={<NoAccess />}>
          <JournalEntriesPanel />
        </Can>
      )}
      {tab === "fiscal-years" && (
        <Can code={PERMISSIONS.accountingFiscalYear.view} fallback={<NoAccess />}>
          <FiscalYearsPanel />
        </Can>
      )}
      {tab === "reports" && <ReportsPanel />}
    </div>
  );
}

function NoAccess() {
  return <p className="text-sm text-slate-500">You don't have access to this section.</p>;
}
