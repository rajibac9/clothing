import { useQuery } from "@tanstack/react-query";
import { useParams } from "react-router-dom";

import { salesApi } from "@/api/services/sales";
import { Badge } from "@/components/ui/Badge";
import { Card, CardBody, CardHeader } from "@/components/ui/Card";
import { FullPageSpinner } from "@/components/layout/FullPageSpinner";
import { PageHeader } from "@/components/layout/PageHeader";
import { formatDate, formatMoney } from "@/utils/format";
import { statusVariant } from "@/utils/statusVariant";

export function SalesOrderDetailPage() {
  const { id } = useParams();
  const { data: order, isLoading } = useQuery({ queryKey: ["sales-orders", id], queryFn: () => salesApi.get(id!) });

  if (isLoading || !order) return <FullPageSpinner />;

  return (
    <div className="flex flex-col gap-4">
      <PageHeader
        title={order.order_number}
        breadcrumbs={[{ label: "Sales", to: "/app/sales" }, { label: order.order_number }]}
        action={<Badge status={statusVariant(order.status)}>{order.status}</Badge>}
      />

      <Card>
        <CardHeader title="Summary" />
        <CardBody className="grid grid-cols-2 gap-4 sm:grid-cols-4">
          <Field label="Customer" value={order.customer_name_snapshot || "Walk-in"} />
          <Field label="Branch" value={order.branch_name ?? "-"} />
          <Field label="Warehouse" value={order.warehouse_name} />
          <Field label="Order Date" value={formatDate(order.order_date)} />
        </CardBody>
      </Card>

      <Card>
        <CardHeader title="Lines" />
        <CardBody>
          <table className="w-full text-left text-sm">
            <thead className="text-xs uppercase text-slate-400">
              <tr>
                <th className="py-1.5">Product</th>
                <th className="py-1.5">Qty</th>
                <th className="py-1.5">Unit Price</th>
                <th className="py-1.5">Total</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-100">
              {order.lines.map((l) => (
                <tr key={l.id}>
                  <td className="py-1.5">{l.product_name ?? "-"}</td>
                  <td className="py-1.5">{l.quantity}</td>
                  <td className="py-1.5">{formatMoney(l.unit_price, order.currency)}</td>
                  <td className="py-1.5">{formatMoney(l.line_total, order.currency)}</td>
                </tr>
              ))}
            </tbody>
          </table>
        </CardBody>
      </Card>

      <Card>
        <CardHeader title="Totals" />
        <CardBody className="ml-auto flex w-full max-w-xs flex-col gap-1.5 sm:w-72">
          <Row label="Subtotal" value={formatMoney(order.subtotal, order.currency)} />
          {order.discount_amount && <Row label="Discount" value={`-${formatMoney(order.discount_amount, order.currency)}`} />}
          {order.tax_amount && <Row label="Tax" value={formatMoney(order.tax_amount, order.currency)} />}
          <Row label="Total" value={formatMoney(order.total_amount, order.currency)} bold />
          {order.balance_due && <Row label="Balance Due" value={formatMoney(order.balance_due, order.currency)} />}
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

function Row({ label, value, bold }: { label: string; value: string; bold?: boolean }) {
  return (
    <div className={`flex items-center justify-between text-sm ${bold ? "border-t border-slate-100 pt-1.5 font-semibold text-slate-900" : "text-slate-600"}`}>
      <span>{label}</span>
      <span>{value}</span>
    </div>
  );
}
