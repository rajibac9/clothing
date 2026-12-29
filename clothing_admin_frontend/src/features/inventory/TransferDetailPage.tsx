import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { useParams } from "react-router-dom";

import { inventoryApi } from "@/api/services/inventory";
import { Button } from "@/components/ui/Button";
import { Card, CardBody, CardHeader } from "@/components/ui/Card";
import { Fact } from "@/components/ui/Fact";
import { Figure, Figures } from "@/components/ui/Figures";
import { MoreMenu } from "@/components/ui/MoreMenu";
import { PieceName } from "@/components/patterns/PieceName";
import { FullPageSpinner } from "@/components/layout/FullPageSpinner";
import { PageHeader } from "@/components/layout/PageHeader";
import { StatusBadge } from "@/components/ui/StatusBadge";
import { useToast } from "@/components/ui/ToastProvider";
import { Can } from "@/permissions/Can";
import { PERMISSIONS } from "@/constants/permissions";
import { friendlyErrorMessage } from "@/utils/apiError";
import { formatDateTime, formatNumber } from "@/utils/format";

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
        breadcrumbs={[{ label: "Transfers", to: "/app/inventory/transfers" }, { label: transfer.reference || transfer.id.slice(0, 8) }]}
        action={
          <div className="flex flex-wrap items-center gap-2">
            <StatusBadge value={transfer.status} />
            {["draft", "pending"].includes(transfer.status) && (
              <Can code={PERMISSIONS.inventoryTransfer.approve}>
                <Button loading={action.isPending} onClick={() => action.mutate(inventoryApi.approveTransfer)}>Approve</Button>
              </Can>
            )}
            {transfer.status === "approved" && <Button loading={action.isPending} onClick={() => action.mutate(inventoryApi.completeTransfer)}>It has arrived</Button>}
            <MoreMenu actions={[["draft", "pending", "approved"].includes(transfer.status) && { label: "Cancel transfer", danger: true, onClick: () => action.mutate(inventoryApi.cancelTransfer) }]} />
          </div>
        }
      />

      <Figures className="sm:grid-cols-3">
        <Figure label="From" value={transfer.source_warehouse_name} />
        <Figure label="To" value={transfer.destination_warehouse_name} />
        <Figure label="Pieces" value={formatNumber(transfer.lines.reduce((sum, l) => sum + Number(l.quantity), 0))} />
      </Figures>

      <div className="grid items-start gap-4 lg:grid-cols-[1fr_20rem]">
        <Card>
          <CardHeader title="Pieces" />
          <CardBody>
            <ul className="divide-y divide-slate-100">
              {transfer.lines.map((l) => (
                <li key={l.id} className="flex items-center justify-between gap-4 py-2.5 first:pt-0 last:pb-0">
                  <PieceName name={l.product_base_name ?? l.product_name} options={l.options} sku={l.sku} image={l.image_url} />
                  <span className="font-medium text-slate-900">{formatNumber(l.quantity)}</span>
                </li>
              ))}
            </ul>
          </CardBody>
        </Card>
        <Card>
          <CardHeader title="Details" />
          <CardBody className="flex flex-col gap-4">
            <Fact label="Asked for by" value={transfer.requested_by_email ?? ""} />
            <Fact label="On" value={formatDateTime(transfer.created_at)} />
            <Fact label="Note" value={transfer.notes} />
          </CardBody>
        </Card>
      </div>
    </div>
  );
}
