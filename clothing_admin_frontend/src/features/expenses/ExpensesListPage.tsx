import { Plus } from "lucide-react";
import { useState } from "react";
import { useNavigate } from "react-router-dom";

import { expensesApi } from "@/api/services/expenses";
import { Badge } from "@/components/ui/Badge";
import { Button } from "@/components/ui/Button";
import { Select } from "@/components/ui/Field";
import { ResourceListPage } from "@/components/patterns/ResourceListPage";
import { Can } from "@/permissions/Can";
import { PERMISSIONS } from "@/constants/permissions";
import type { Expense } from "@/types/expenses";
import { formatDate, formatMoney } from "@/utils/format";
import { statusVariant } from "@/utils/statusVariant";

const STATUS_OPTIONS = [
  { value: "draft", label: "Draft" },
  { value: "submitted", label: "Submitted" },
  { value: "approved", label: "Approved" },
  { value: "rejected", label: "Rejected" },
  { value: "paid", label: "Paid" },
  { value: "cancelled", label: "Cancelled" },
];

export function ExpensesListPage() {
  const navigate = useNavigate();
  const [status, setStatus] = useState("");

  return (
    <ResourceListPage<Expense>
      title="Expenses"
      description="Everything your business has spent."
      queryKey={`expenses-${status}`}
      listFn={(params) => expensesApi.list({ ...params, status: status || undefined })}
      rowKey={(e) => e.id}
      onRowClick={(e) => navigate(`/app/expenses/${e.id}`)}
      searchPlaceholder="Search by expense number, description..."
      emptyTitle="No expenses recorded yet"
      headerAction={
        <div className="flex items-center gap-2">
          <Can code={PERMISSIONS.expenseCategory.view}>
            <Button variant="outline" onClick={() => navigate("/app/expenses/settings")}>Categories &amp; Payees</Button>
          </Can>
          <Can code={PERMISSIONS.expense.create}>
            <Button onClick={() => navigate("/app/expenses/new")}>
              <Plus className="h-4 w-4" /> New Expense
            </Button>
          </Can>
        </div>
      }
      extraFilters={<Select value={status} onChange={(e) => setStatus(e.target.value)} options={STATUS_OPTIONS} placeholder="All statuses" className="w-40" />}
      columns={[
        { key: "expense_number", header: "Expense #", render: (e) => <span className="font-medium text-slate-900">{e.expense_number}</span> },
        { key: "category_name", header: "Category", render: (e) => e.category_name },
        { key: "description", header: "Description", render: (e) => <span className="truncate">{e.description}</span> },
        { key: "total_amount", header: "Amount", render: (e) => formatMoney(e.total_amount ?? e.subtotal, e.currency) },
        { key: "status", header: "Status", render: (e) => <Badge status={statusVariant(e.status)}>{e.status}</Badge> },
        { key: "expense_date", header: "Date", render: (e) => formatDate(e.expense_date) },
      ]}
    />
  );
}
