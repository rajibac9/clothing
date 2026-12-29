import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { useParams } from "react-router-dom";

import { goodsReceiptsApi } from "@/api/services/purchasing";
import { Button } from "@/components/ui/Button";
import { Card, CardBody, CardHeader } from "@/components/ui/Card";
import { Fact } from "@/components/ui/Fact";
import { FullPageSpinner } from "@/components/layout/FullPageSpinner";
import { PageHeader } from "@/components/layout/PageHeader";
import { PieceName } from "@/components/patterns/PieceName";
import { StatusBadge } from "@/components/ui/StatusBadge";
import { useToast } from "@/components/ui/ToastProvider";
import { Can } from "@/permissions/Can";
import { PERMISSIONS } from "@/constants/permissions";
import { friendlyErrorMessage } from "@/utils/apiError";
import { formatDateTime, formatNumber } from "@/utils/format";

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
          <div className="flex flex-wrap items-center gap-2">
            <StatusBadge value={receipt.status} />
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
          <Fact label="Warehouse" value={receipt.warehouse_name} />
          <Fact label="Counted by" value={receipt.received_by_email ?? "-"} />
          <Fact label="Their delivery note" value={receipt.supplier_delivery_note || "-"} />
          <Fact label="Added to the stock" value={formatDateTime(receipt.posted_at)} />
        </CardBody>
      </Card>

      <Card>
        <CardHeader title="Pieces" />
        <CardBody>
          <table className="w-full text-left text-sm">
            <thead className="border-b border-slate-200 text-[13px] text-slate-500 [&_th]:font-medium">
              <tr>
                <th className="py-2.5">Product</th>
                <th className="py-2.5 text-right">How many</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-100">
              {receipt.lines.map((l) => (
                <tr key={l.id}>
                  <td className="py-2.5"><PieceName name={l.product_name} options={l.options} image={l.image_url} /></td>
                  <td className="py-2.5 text-right font-medium text-slate-900">{formatNumber(l.quantity)}</td>
                </tr>
              ))}
            </tbody>
          </table>
        </CardBody>
      </Card>
    </div>
  );
}
