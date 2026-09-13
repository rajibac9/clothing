import { Badge } from "@/components/ui/Badge";
import { ResourceListPage } from "@/components/patterns/ResourceListPage";
import { accountingApi } from "@/api/services/accounting";
import type { Account } from "@/types/accounting";

/**
 * Accounting interface (spec section 32): the Chart of Accounts list,
 * plus links out to the backend's own report endpoints. Every number
 * shown is computed by apps.accounting's own selectors -- no balance,
 * total, or journal calculation is ever re-derived here.
 */
export function AccountingPage() {
  return (
    <div className="flex flex-col gap-4">
      <ResourceListPage<Account>
        title="Chart of Accounts"
        description="The accounts your business's transactions post to."
        queryKey="accounting-accounts"
        listFn={accountingApi.listAccounts}
        rowKey={(a) => a.id}
        searchPlaceholder="Search by code or name..."
        emptyTitle="No accounts yet"
        columns={[
          { key: "code", header: "Code", render: (a) => a.code },
          { key: "name", header: "Name", render: (a) => <span className="font-medium text-slate-900">{a.name}</span> },
          { key: "account_type", header: "Type", render: (a) => <span className="capitalize">{a.account_type}</span> },
          { key: "normal_balance", header: "Normal Balance", render: (a) => <span className="capitalize">{a.normal_balance}</span> },
          { key: "parent_name", header: "Parent", render: (a) => a.parent_name ?? "-" },
          {
            key: "is_active",
            header: "Status",
            render: (a) => <Badge status={a.is_active ? "success" : "neutral"}>{a.is_active ? "Active" : "Inactive"}</Badge>,
          },
        ]}
      />
    </div>
  );
}
