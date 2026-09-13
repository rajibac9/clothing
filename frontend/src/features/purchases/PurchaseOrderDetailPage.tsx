import { useQuery } from "@tanstack/react-query";
import { useParams } from "react-router-dom";

import { purchasingApi } from "@/api/services/purchasing";
import { Badge } from "@/components/ui/Badge";
import { Card, CardBody, CardHeader } from "@/components/ui/Card";
import { FullPageSpinner } from "@/components/layout/FullPageSpinner";
import { PageHeader } from "@/components/layout/PageHeader";
import { formatDate, formatMoney } from "@/utils/format";
import { statusVariant } from "@/utils/statusVariant";

export function PurchaseOrderDetailPage() {
  const { id } = useParams();
  const { data: order, isLoading } = useQuery({ queryKey: ["purchase-orders", id], queryFn: () => purchasingApi.get(id!) });

  if (isLoading || !order) return <FullPageSpinner />;

  return (
    <div className="flex flex-col gap-4">
      <PageHeader
        title={order.po_number}
        breadcrumbs={[{ label: "Purchases", to: "/app/purchases" }, { label: order.po_number }]}
        action={<Badge status={statusVariant(order.status)}>{order.status}</Badge>}
      />
      <Card>
        <CardHeader title="Summary" />
        <CardBody className="grid grid-cols-2 gap-4 sm:grid-cols-4">
          <Field label="Supplier" value={order.supplier_name} />
          <Field label="Warehouse" value={order.warehouse_name} />
          <Field label="Order Date" value={formatDate(order.order_date)} />
          <Field label="Expected Delivery" value={order.expected_delivery_date ? formatDate(order.expected_delivery_date) : "-"} />
          <Field label="Subtotal" value={formatMoney(order.subtotal, order.currency)} />
          <Field label="Total" value={formatMoney(order.total_amount, order.currency)} />
        </CardBody>
      </Card>
    </div>
  );
}

function Field({ label, value }: { label: string; value: string }) {
  return (
    <div>
      <p className="text-xs uppercase tracking-wide text-slate-400">{label}</p>
      <p className="text-sm text-slate-800">{value}</p>
    </div>
  );
}
