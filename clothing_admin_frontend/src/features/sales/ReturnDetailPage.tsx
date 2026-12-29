import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { useState } from "react";
import { useNavigate, useParams } from "react-router-dom";

import { returnsApi } from "@/api/services/returns";
import { Button } from "@/components/ui/Button";
import { Card, CardBody, CardHeader } from "@/components/ui/Card";
import { Alert } from "@/components/ui/Alert";
import { Figure, Figures } from "@/components/ui/Figures";
import { MoreMenu } from "@/components/ui/MoreMenu";
import { PieceName } from "@/components/patterns/PieceName";
import { ConfirmDialog } from "@/components/ui/ConfirmDialog";
import { Modal } from "@/components/ui/Modal";
import { Textarea } from "@/components/ui/Field";
import { FullPageSpinner } from "@/components/layout/FullPageSpinner";
import { PageHeader } from "@/components/layout/PageHeader";
import { StatusBadge } from "@/components/ui/StatusBadge";
import { useToast } from "@/components/ui/ToastProvider";
import { RemoveButton } from "@/components/ui/RemoveButton";
import { Can } from "@/permissions/Can";
import { useCan } from "@/permissions/useCan";
import { PERMISSIONS } from "@/constants/permissions";
import { friendlyErrorMessage } from "@/utils/apiError";
import { formatDate, formatMoney, formatNumber } from "@/utils/format";

/** Mirrors ReturnStatus's own one-way DAG exactly (see the model's own
 * docstring): draft -> requested -> approved -> received -> completed,
 * with reject/cancel branches -- UX only, the backend is the real gate. */
function nextActions(status: string) {
  return {
    canEditLines: status === "draft",
    canDelete: status === "draft",
    canSubmit: status === "draft",
    canApprove: status === "requested",
    canReject: ["requested", "approved"].includes(status),
    canReceive: status === "approved",
    canComplete: status === "received",
    canCancel: ["draft", "requested", "approved"].includes(status),
  };
}

export function ReturnDetailPage() {
  const { id } = useParams();
  const navigate = useNavigate();
  const queryClient = useQueryClient();
  const { push } = useToast();
  const { can } = useCan();
  const [confirming, setConfirming] = useState<"cancel" | "delete" | null>(null);
  const [rejecting, setRejecting] = useState(false);
  const [rejectReason, setRejectReason] = useState("");

  const { data: ret, isLoading } = useQuery({ queryKey: ["sales-returns", id], queryFn: () => returnsApi.get(id!) });

  const invalidate = () => {
    void queryClient.invalidateQueries({ queryKey: ["sales-returns", id] });
    void queryClient.invalidateQueries({ queryKey: ["sales-returns"] });
  };

  const action = useMutation({
    mutationFn: (fn: (id: string) => Promise<unknown>) => fn(id!),
    onSuccess: () => {
      invalidate();
      push({ variant: "success", title: "Return updated" });
      setConfirming(null);
    },
    onError: (err) => push({ variant: "error", title: "Couldn't update return", description: friendlyErrorMessage(err) }),
  });

  const remove = useMutation({
    mutationFn: () => returnsApi.remove(id!),
    onSuccess: () => {
      void queryClient.invalidateQueries({ queryKey: ["sales-returns"] });
      push({ variant: "success", title: "Return deleted" });
      navigate("/app/sales/returns");
    },
    onError: (err) => push({ variant: "error", title: "Couldn't delete return", description: friendlyErrorMessage(err) }),
  });

  const reject = useMutation({
    mutationFn: () => returnsApi.reject(id!, rejectReason),
    onSuccess: () => {
      invalidate();
      push({ variant: "success", title: "Return rejected" });
      setRejecting(false);
      setRejectReason("");
    },
    onError: (err) => push({ variant: "error", title: "Couldn't reject return", description: friendlyErrorMessage(err) }),
  });

  const removeLine = useMutation({
    mutationFn: (lineId: number) => returnsApi.removeLine(id!, lineId),
    onSuccess: () => {
      invalidate();
      push({ variant: "success", title: "Piece removed" });
    },
    onError: (err) => push({ variant: "error", title: "Couldn't remove it", description: friendlyErrorMessage(err) }),
  });

  if (isLoading || !ret) return <FullPageSpinner />;
  const actions = nextActions(ret.status);

  return (
    <div className="flex flex-col gap-4">
      <PageHeader
        title={ret.return_number}
        breadcrumbs={[{ label: "Returns", to: "/app/sales/returns" }, { label: ret.return_number }]}
        action={
          <div className="flex flex-wrap items-center gap-2">
            <StatusBadge value={ret.status} />
            {actions.canSubmit && (
              <Can code={PERMISSIONS.returnRecord.submit}>
                <Button loading={action.isPending} onClick={() => action.mutate(returnsApi.submit)}>Send for approval</Button>
              </Can>
            )}
            {actions.canApprove && (
              <Can code={PERMISSIONS.returnRecord.approve}>
                <Button loading={action.isPending} onClick={() => action.mutate(returnsApi.approve)}>Approve</Button>
              </Can>
            )}
            {actions.canReceive && (
              <Can code={PERMISSIONS.returnRecord.receive}>
                <Button loading={action.isPending} onClick={() => action.mutate(returnsApi.receive)}>The pieces are back</Button>
              </Can>
            )}
            {actions.canComplete && (
              <Can code={PERMISSIONS.returnRecord.complete}>
                <Button loading={action.isPending} onClick={() => action.mutate(returnsApi.complete)}>Give the money back</Button>
              </Can>
            )}
            <MoreMenu
              actions={[
                actions.canReject && can(PERMISSIONS.returnRecord.reject) && { label: "Say no to it", danger: true, onClick: () => setRejecting(true) },
                actions.canCancel && can(PERMISSIONS.returnRecord.cancel) && { label: "Cancel return", danger: true, onClick: () => setConfirming("cancel") },
                actions.canDelete && can(PERMISSIONS.returnRecord.create) && { label: "Delete draft", danger: true, onClick: () => setConfirming("delete") },
              ]}
            />
          </div>
        }
      />

      {ret.rejection_reason && <Alert variant="danger" title="Not accepted">{ret.rejection_reason}</Alert>}

      <Figures className="lg:grid-cols-4">
        <Figure label="To give back" value={formatMoney(ret.total_refund_amount)} />
        <Figure label="Pieces" value={formatNumber(ret.lines.reduce((sum, l) => sum + Number(l.quantity), 0))} note={`To ${ret.warehouse_name}`} />
        <Figure label="Order" value={ret.sales_order_number} to={`/app/sales/${ret.sales_order_id}`} />
        <Figure label="Written down" value={formatDate(ret.created_at, "MMM d")} note={ret.requested_by_email ?? undefined} />
      </Figures>

      <Card>
        <CardHeader title="Pieces" />
        <CardBody>
          <table className="w-full text-left text-sm">
            <thead className="border-b border-slate-200 text-[13px] text-slate-500 [&_th]:font-medium">
              <tr>
                <th className="py-2.5">Product</th>
                <th className="py-2.5 text-right">How many</th>
                <th className="py-2.5 pl-6">Why</th>
                <th className="py-2.5">Back on sale</th>
                <th className="py-2.5 text-right">Money back</th>
                {actions.canEditLines && <th className="py-2.5"><span className="sr-only">Remove</span></th>}
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-100">
              {ret.lines.map((l) => (
                <tr key={l.id}>
                  <td className="py-2.5"><PieceName name={l.product_name} options={l.options} sku={l.sku} image={l.image_url} /></td>
                  <td className="py-2.5 text-right">{formatNumber(l.quantity)}</td>
                  <td className="py-2.5 pl-6">{l.reason_name}</td>
                  <td className="py-2.5">{l.is_restockable ? "Yes" : "No"}</td>
                  <td className="py-2.5 text-right font-medium text-slate-900">{formatMoney(l.refund_amount)}</td>
                  {actions.canEditLines && (
                    <td className="py-2.5 text-right">
                      <RemoveButton what={l.product_name || "this item"} onRemove={() => removeLine.mutate(l.id)} />
                    </td>
                  )}
                </tr>
              ))}
            </tbody>
          </table>
        </CardBody>
      </Card>

      <ConfirmDialog
        open={confirming === "cancel"}
        title="Cancel this return?"
        description="This return will be marked cancelled and can no longer be processed."
        confirmLabel="Cancel the return"
        loading={action.isPending}
        onCancel={() => setConfirming(null)}
        onConfirm={() => action.mutate(returnsApi.cancel)}
      />
      <ConfirmDialog
        open={confirming === "delete"}
        title="Delete this draft return?"
        description="This permanently removes the draft. This cannot be undone."
        confirmLabel="Delete"
        loading={remove.isPending}
        onCancel={() => setConfirming(null)}
        onConfirm={() => remove.mutate()}
      />

      <Modal
        open={rejecting}
        onClose={() => setRejecting(false)}
        title="Why not?"
        footer={
          <>
            <Button variant="outline" onClick={() => setRejecting(false)}>Cancel</Button>
            <Button variant="danger" disabled={!rejectReason.trim()} loading={reject.isPending} onClick={() => reject.mutate()}>
              Say no
            </Button>
          </>
        }
      >
        <Textarea label="Reason" required value={rejectReason} onChange={(e) => setRejectReason(e.target.value)} />
      </Modal>
    </div>
  );
}
