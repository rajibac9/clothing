import { useNavigate } from "react-router-dom";

import { purchasingApi } from "@/api/services/purchasing";
import { Badge } from "@/components/ui/Badge";
import { ResourceListPage } from "@/components/patterns/ResourceListPage";
import type { PurchaseOrder } from "@/types/purchasing";
import { formatDate, formatMoney } from "@/utils/format";
import { statusVariant } from "@/utils/statusVariant";

export function PurchasesListPage() {
  const navigate = useNavigate();
  return (
    <ResourceListPage<PurchaseOrder>
      title="Purchase Orders"
      description="Orders placed with your suppliers."
      queryKey="purchase-orders"
      listFn={purchasingApi.list}
      rowKey={(o) => o.id}
      onRowClick={(o) => navigate(`/app/purchases/${o.id}`)}
      searchPlaceholder="Search by PO number, supplier..."
      emptyTitle="No purchase orders yet"
      columns={[
        { key: "po_number", header: "PO #", render: (o) => <span className="font-medium text-slate-900">{o.po_number}</span> },
        { key: "supplier_name", header: "Supplier", render: (o) => o.supplier_name },
        { key: "warehouse_name", header: "Warehouse", render: (o) => o.warehouse_name },
        { key: "total_amount", header: "Total", render: (o) => formatMoney(o.total_amount, o.currency) },
        { key: "status", header: "Status", render: (o) => <Badge status={statusVariant(o.status)}>{o.status}</Badge> },
        { key: "order_date", header: "Date", render: (o) => formatDate(o.order_date) },
      ]}
    />
  );
}
