import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { useParams } from "react-router-dom";

import { inventoryApi } from "@/api/services/inventory";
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

/** Status shown exactly as the backend reports it (spec section 20:
 * Draft/Pending/Approved/Completed/Cancelled) -- never a client-side
 * guess about what state a transfer is in. */
export function TransferDetailPage() {
  const { id } = useParams();
  const queryClient = useQueryClient();
  const { push } = useToast();

  const { data: transfer, isLoading } = useQuery({
    queryKey: ["stock-transfers", id],
    queryFn: () => inventoryApi.getTransfer(id!),
  });

  const action = useMutation({
    mutationFn: (fn: (id: string) => Promise<unknown>) => fn(id!),
    onSuccess: () => {
      void queryClient.invalidateQueries({ queryKey: ["stock-transfers"] });
      push({ variant: "success", title: "Transfer updated" });
    },
    onError: (err) => push({ variant: "error", title: "Couldn't update transfer", description: friendlyErrorMessage(err) }),
  });

  if (isLoading || !transfer) return <FullPageSpinner />;

  return (
    <div className="flex flex-col gap-4">
      <PageHeader
        title={transfer.reference || `Transfer ${transfer.id.slice(0, 8)}`}
        breadcrumbs={[{ label: "Transfers", to: "/app/inventory/transfers" }, { label: "Detail" }]}
        action={
          <>
            {transfer.status === "pending" && (
              <Can code={PERMISSIONS.inventoryTransfer.approve}>
                <Button onClick={() => action.mutate(inventoryApi.approveTransfer)}>Approve</Button>
              </Can>
            )}
            {transfer.status === "approved" && <Button onClick={() => action.mutate(inventoryApi.completeTransfer)}>Mark Completed</Button>}
            {["draft", "pending", "approved"].includes(transfer.status) && (
              <Button variant="outline" onClick={() => action.mutate(inventoryApi.cancelTransfer)}>
                Cancel
              </Button>
            )}
          </>
        }
      />

      <div className="flex items-center gap-3">
        <Badge status={statusVariant(transfer.status)}>{transfer.status}</Badge>
        <span className="text-sm text-slate-500">
          {transfer.source_warehouse_name} &rarr; {transfer.destination_warehouse_name}
        </span>
      </div>

      <Card>
        <CardHeader title="Lines" />
        <CardBody>
          <table className="w-full text-left text-sm">
            <thead className="text-xs uppercase text-slate-400">
              <tr>
                <th className="py-1.5">Product</th>
                <th className="py-1.5">Quantity</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-100">
              {transfer.lines.map((l) => (
                <tr key={l.id}>
                  <td className="py-1.5">{l.product_name ?? "-"}</td>
                  <td className="py-1.5">{l.quantity}</td>
                </tr>
              ))}
            </tbody>
          </table>
        </CardBody>
      </Card>

      <Card>
        <CardHeader title="Details" />
        <CardBody className="grid grid-cols-2 gap-4 text-sm">
          <div>
            <p className="text-xs uppercase text-slate-400">Requested By</p>
            <p>{transfer.requested_by_email ?? "-"}</p>
          </div>
          <div>
            <p className="text-xs uppercase text-slate-400">Created</p>
            <p>{formatDateTime(transfer.created_at)}</p>
          </div>
          <div>
            <p className="text-xs uppercase text-slate-400">Notes</p>
            <p>{transfer.notes || "-"}</p>
          </div>
        </CardBody>
      </Card>
    </div>
  );
}
