import { useNavigate } from "react-router-dom";

import { salesApi } from "@/api/services/sales";
import { Badge } from "@/components/ui/Badge";
import { ResourceListPage } from "@/components/patterns/ResourceListPage";
import type { SalesOrder } from "@/types/sales";
import { formatDate, formatMoney } from "@/utils/format";
import { statusVariant } from "@/utils/statusVariant";

export function SalesListPage() {
  const navigate = useNavigate();
  return (
    <ResourceListPage<SalesOrder>
      title="Sales Orders"
      description="Every sale recorded across your business."
      queryKey="sales-orders"
      listFn={salesApi.list}
      rowKey={(o) => o.id}
      onRowClick={(o) => navigate(`/app/sales/${o.id}`)}
      searchPlaceholder="Search by order number, customer..."
      emptyTitle="No sales yet"
      emptyDescription="Sales made in POS or created directly will appear here."
      columns={[
        { key: "order_number", header: "Order #", render: (o) => <span className="font-medium text-slate-900">{o.order_number}</span> },
        { key: "customer_name_snapshot", header: "Customer", render: (o) => o.customer_name_snapshot || "Walk-in" },
        { key: "branch_name", header: "Branch", render: (o) => o.branch_name ?? "-" },
        { key: "total_amount", header: "Total", render: (o) => formatMoney(o.total_amount, o.currency) },
        { key: "status", header: "Status", render: (o) => <Badge status={statusVariant(o.status)}>{o.status}</Badge> },
        { key: "order_date", header: "Date", render: (o) => formatDate(o.order_date) },
      ]}
    />
  );
}
