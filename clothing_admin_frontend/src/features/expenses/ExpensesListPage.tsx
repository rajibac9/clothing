import { Plus } from "lucide-react";
import { useNavigate } from "react-router-dom";

import { useTenant } from "@/app/providers/TenantProvider";
import { expensesApi } from "@/api/services/expenses";
import { Button } from "@/components/ui/Button";
import { Select } from "@/components/ui/Field";
import { ResourceListPage } from "@/components/patterns/ResourceListPage";
import { StatusBadge } from "@/components/ui/StatusBadge";
import { Can } from "@/permissions/Can";
import { PERMISSIONS } from "@/constants/permissions";
import { useUrlState } from "@/hooks/useUrlState";
import type { Expense } from "@/types/expenses";
import { formatDate, formatMoney } from "@/utils/format";

const STATUS_OPTIONS = [
  { value: "draft", label: "Draft" },
  { value: "submitted", label: "Waiting for approval" },
  { value: "approved", label: "Approved" },
  { value: "rejected", label: "Rejected" },
  { value: "paid", label: "Paid" },
  { value: "cancelled", label: "Cancelled" },
];

export function ExpensesListPage() {
  const navigate = useNavigate();
  const [status, setStatus] = useUrlState("status");
  const [branch, setBranch] = useUrlState("branch");
  const { branches } = useTenant();

  return (
    <ResourceListPage<Expense>
      title="Expenses"
      description="What the shop spends, apart from buying stock."
      queryKey={`expenses-${status}-${branch}`}
      listFn={(params) => expensesApi.list({ ...params, status: status || undefined, branch: branch || undefined })}
      rowKey={(e) => e.id}
      onRowClick={(e) => navigate(`/app/expenses/${e.id}`)}
      searchPlaceholder="Search by expense number, description..."
      emptyTitle="No expenses yet"
      emptyDescription="Rent, bags, tea, a taxi to the courier: write it down here, and the reports show what you really earn."
      headerAction={
        <div className="flex items-center gap-2">
          <Can code={PERMISSIONS.expenseCategory.view}>
            <Button variant="outline" onClick={() => navigate("/app/expenses/settings")}>Categories &amp; Payees</Button>
          </Can>
          <Can code={PERMISSIONS.expense.create}>
            <Button onClick={() => navigate("/app/expenses/new")}>
              <Plus className="h-4 w-4" /> New expense
            </Button>
          </Can>
        </div>
      }
      extraFilters={
        <>
          <Select aria-label="Status" value={status} onChange={(e) => setStatus(e.target.value)} options={STATUS_OPTIONS} placeholder="All statuses" className="w-40" />
          {branches.length > 1 && (
            <Select aria-label="Branch" value={branch} onChange={(e) => setBranch(e.target.value)} options={branches.map((b) => ({ value: b.id, label: b.name }))} placeholder="All branches" className="w-44" />
          )}
        </>
      }
      columns={[
        { key: "expense_number", header: "Expense #", render: (e) => <span className="font-medium text-slate-900">{e.expense_number}</span> },
        { key: "category_name", header: "Category", render: (e) => e.category_name },
        { key: "description", header: "Description", render: (e) => <span className="truncate">{e.description}</span> },
        { key: "total_amount", header: "Amount", numeric: true, render: (e) => formatMoney(e.total_amount ?? e.subtotal, e.currency) },
        { key: "status", header: "Status", render: (e) => <StatusBadge value={e.status} /> },
        { key: "expense_date", header: "Date", render: (e) => formatDate(e.expense_date) },
      ]}
    />
  );
}
