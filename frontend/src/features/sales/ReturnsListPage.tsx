import { Badge } from "@/components/ui/Badge";
import { ResourceListPage } from "@/components/patterns/ResourceListPage";
import { returnsApi } from "@/api/services/returns";
import type { SalesReturn } from "@/types/returns";
import { formatDate, formatMoney } from "@/utils/format";
import { statusVariant } from "@/utils/statusVariant";

export function ReturnsListPage() {
  return (
    <ResourceListPage<SalesReturn>
      title="Sales Returns"
      description="Products returned by customers."
      queryKey="sales-returns"
      listFn={returnsApi.list}
      rowKey={(r) => r.id}
      emptyTitle="No returns yet"
      columns={[
        { key: "return_number", header: "Return #", render: (r) => <span className="font-medium text-slate-900">{r.return_number}</span> },
        { key: "sales_order_number", header: "Order", render: (r) => r.sales_order_number },
        { key: "warehouse_name", header: "Warehouse", render: (r) => r.warehouse_name },
        { key: "total_refund_amount", header: "Refund", render: (r) => formatMoney(r.total_refund_amount) },
        { key: "status", header: "Status", render: (r) => <Badge status={statusVariant(r.status)}>{r.status}</Badge> },
        { key: "created_at", header: "Date", render: (r) => formatDate(r.created_at) },
      ]}
    />
  );
}
