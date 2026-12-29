import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { useParams } from "react-router-dom";

import { fulfillmentsApi } from "@/api/services/sales";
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

export function FulfillmentDetailPage() {
  const { id } = useParams();
  const queryClient = useQueryClient();
  const { push } = useToast();

  const { data: fulfillment, isLoading } = useQuery({
    queryKey: ["sales-fulfillments", "detail", id],
    queryFn: () => fulfillmentsApi.get(id!),
  });

  const cancel = useMutation({
    mutationFn: () => fulfillmentsApi.cancel(id!),
    onSuccess: () => {
      void queryClient.invalidateQueries({ queryKey: ["sales-fulfillments"] });
      void queryClient.invalidateQueries({ queryKey: ["sales-orders"] });
      push({ variant: "success", title: "Cancelled. The pieces are back in stock." });
    },
    onError: (err) => push({ variant: "error", title: "Couldn't cancel", description: friendlyErrorMessage(err) }),
  });

  if (isLoading || !fulfillment) return <FullPageSpinner />;

  return (
    <div className="flex flex-col gap-4">
      <PageHeader
        title={fulfillment.fulfillment_number}
        breadcrumbs={[
          { label: "Sales", to: "/app/sales" },
          { label: fulfillment.order_number, to: `/app/sales/${fulfillment.sales_order_id}` },
          { label: fulfillment.fulfillment_number },
        ]}
        action={
          <div className="flex flex-wrap items-center gap-2">
            <StatusBadge value={fulfillment.status} />
            {fulfillment.status === "draft" && (
              <Can code={PERMISSIONS.fulfillment.cancel}>
                <Button variant="danger" loading={cancel.isPending} onClick={() => cancel.mutate()}>
                  Cancel
                </Button>
              </Can>
            )}
          </div>
        }
      />

      <Card>
        <CardBody className="grid grid-cols-2 gap-4 sm:grid-cols-4">
          <Fact label="Warehouse" value={fulfillment.warehouse_name} />
          <Fact label="Packed by" value={fulfillment.fulfilled_by_email ?? "-"} />
          <Fact label="Taken from the stock" value={formatDateTime(fulfillment.fulfilled_at)} />
          <Fact label="Created" value={formatDateTime(fulfillment.created_at)} />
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
              {fulfillment.lines.map((l) => (
                <tr key={l.id}>
                  <td className="py-2.5"><PieceName name={l.product_name} options={l.options} image={l.image_url} /></td>
                  <td className="py-2.5 text-right font-medium text-slate-900">{formatNumber(l.quantity)}</td>
                </tr>
              ))}
            </tbody>
          </table>
        </CardBody>
      </Card>

      {fulfillment.notes && (
        <Card>
          <CardHeader title="Notes" />
          <CardBody className="text-sm text-slate-700">{fulfillment.notes}</CardBody>
        </Card>
      )}
    </div>
  );
}
