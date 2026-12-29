import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { useParams } from "react-router-dom";

import { fulfillmentsApi } from "@/api/services/sales";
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
      push({ variant: "success", title: "Fulfillment cancelled" });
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
          <div className="flex items-center gap-2">
            <Badge status={statusVariant(fulfillment.status)}>{fulfillment.status}</Badge>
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
          <Field label="Warehouse" value={fulfillment.warehouse_name} />
          <Field label="Fulfilled By" value={fulfillment.fulfilled_by_email ?? "-"} />
          <Field label="Fulfilled At" value={formatDateTime(fulfillment.fulfilled_at)} />
          <Field label="Created" value={formatDateTime(fulfillment.created_at)} />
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
              {fulfillment.lines.map((l) => (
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

      {fulfillment.notes && (
        <Card>
          <CardHeader title="Notes" />
          <CardBody className="text-sm text-slate-700">{fulfillment.notes}</CardBody>
        </Card>
      )}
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
