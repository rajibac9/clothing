import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { useParams } from "react-router-dom";

import { goodsReceiptsApi } from "@/api/services/purchasing";
import { Badge } from "@/components/ui/Badge";
import { Button } from "@/components/ui/Button";
import { Card, CardBody, CardHeader } from "@/components/ui/Card";
import { FullPageSpinner } from "@/components/layout/FullPageSpinner";
import { PageHeader } from "@/components/layout/PageHeader";
import { useToast } from "@/components/ui/ToastProvider";
import { Can } from "@/permissions/Can";
import { PERMISSIONS } from "@/constants/permissions";
import { friendlyErrorMessage } from "@/utils/apiError";
import { formatDateTime } from "@/utils/format";
import { statusVariant } from "@/utils/statusVariant";

export function GoodsReceiptDetailPage() {
  const { id } = useParams();
  const queryClient = useQueryClient();
  const { push } = useToast();

  const { data: receipt, isLoading } = useQuery({ queryKey: ["goods-receipts", "detail", id], queryFn: () => goodsReceiptsApi.get(id!) });

  const cancel = useMutation({
    mutationFn: () => goodsReceiptsApi.cancel(id!),
    onSuccess: () => {
      void queryClient.invalidateQueries({ queryKey: ["goods-receipts"] });
      void queryClient.invalidateQueries({ queryKey: ["purchase-orders"] });
      push({ variant: "success", title: "Receipt cancelled" });
    },
    onError: (err) => push({ variant: "error", title: "Couldn't cancel", description: friendlyErrorMessage(err) }),
  });

  if (isLoading || !receipt) return <FullPageSpinner />;

  return (
    <div className="flex flex-col gap-4">
      <PageHeader
        title={receipt.receipt_number}
        breadcrumbs={[
          { label: "Purchases", to: "/app/purchases" },
          { label: receipt.po_number, to: `/app/purchases/${receipt.purchase_order_id}` },
          { label: receipt.receipt_number },
        ]}
        action={
          <div className="flex items-center gap-2">
            <Badge status={statusVariant(receipt.status)}>{receipt.status}</Badge>
            {receipt.status === "draft" && (
              <Can code={PERMISSIONS.goodsReceipt.cancel}>
                <Button variant="danger" loading={cancel.isPending} onClick={() => cancel.mutate()}>Cancel</Button>
              </Can>
            )}
          </div>
        }
      />

      <Card>
        <CardBody className="grid grid-cols-2 gap-4 sm:grid-cols-4">
          <Field label="Warehouse" value={receipt.warehouse_name} />
          <Field label="Received By" value={receipt.received_by_email ?? "-"} />
          <Field label="Delivery Note" value={receipt.supplier_delivery_note || "-"} />
          <Field label="Posted" value={formatDateTime(receipt.posted_at)} />
        </CardBody>
      </Card>

      <Card>
        <CardHeader title="Lines" />
        <CardBody>
          <table className="w-full text-left text-sm">
            <thead className="text-xs uppercase text-slate-400">
              <tr>
                <th className="py-1.5">Product</th>
                <th className="py-1.5">Quantity</th>
                <th className="py-1.5">Unit</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-100">
              {receipt.lines.map((l) => (
                <tr key={l.id}>
                  <td className="py-1.5">{l.product_name}</td>
                  <td className="py-1.5">{l.quantity}</td>
                  <td className="py-1.5">{l.unit_code ?? "-"}</td>
                </tr>
              ))}
            </tbody>
          </table>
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
