import { Badge } from "@/components/ui/Badge";
import { ResourceListPage } from "@/components/patterns/ResourceListPage";
import { expensesApi } from "@/api/services/expenses";
import type { Expense } from "@/types/expenses";
import { formatDate, formatMoney } from "@/utils/format";
import { statusVariant } from "@/utils/statusVariant";

export function ExpensesListPage() {
  return (
    <ResourceListPage<Expense>
      title="Expenses"
      description="Everything your business has spent."
      queryKey="expenses"
      listFn={expensesApi.list}
      rowKey={(e) => e.id}
      searchPlaceholder="Search by expense number, description..."
      emptyTitle="No expenses recorded yet"
      columns={[
        { key: "expense_number", header: "Expense #", render: (e) => <span className="font-medium text-slate-900">{e.expense_number}</span> },
        { key: "category_name", header: "Category", render: (e) => e.category_name },
        { key: "description", header: "Description", render: (e) => <span className="truncate">{e.description}</span> },
        { key: "subtotal", header: "Amount", render: (e) => formatMoney(e.total_amount ?? e.subtotal, e.currency) },
        { key: "status", header: "Status", render: (e) => <Badge status={statusVariant(e.status)}>{e.status}</Badge> },
        { key: "expense_date", header: "Date", render: (e) => formatDate(e.expense_date) },
      ]}
    />
  );
}
