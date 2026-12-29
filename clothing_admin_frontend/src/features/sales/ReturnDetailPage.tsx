import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { Trash2 } from "lucide-react";
import { useState } from "react";
import { useNavigate, useParams } from "react-router-dom";

import { returnsApi } from "@/api/services/returns";
import { Badge } from "@/components/ui/Badge";
import { Button } from "@/components/ui/Button";
import { Card, CardBody, CardHeader } from "@/components/ui/Card";
import { ConfirmDialog } from "@/components/ui/ConfirmDialog";
import { Modal } from "@/components/ui/Modal";
import { Textarea } from "@/components/ui/Field";
import { FullPageSpinner } from "@/components/layout/FullPageSpinner";
import { PageHeader } from "@/components/layout/PageHeader";
import { useToast } from "@/components/ui/ToastProvider";
import { Can } from "@/permissions/Can";
import { PERMISSIONS } from "@/constants/permissions";
import { friendlyErrorMessage } from "@/utils/apiError";
import { formatDateTime, formatMoney } from "@/utils/format";
import { statusVariant } from "@/utils/statusVariant";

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
      push({ variant: "success", title: "Line removed" });
    },
    onError: (err) => push({ variant: "error", title: "Couldn't remove line", description: friendlyErrorMessage(err) }),
  });

  if (isLoading || !ret) return <FullPageSpinner />;
  const actions = nextActions(ret.status);

  return (
    <div className="flex flex-col gap-4">
      <PageHeader
        title={ret.return_number}
        breadcrumbs={[{ label: "Returns", to: "/app/sales/returns" }, { label: ret.return_number }]}
        action={
          <div className="flex items-center gap-2">
            <Badge status={statusVariant(ret.status)}>{ret.status}</Badge>
            {actions.canSubmit && (
              <Can code={PERMISSIONS.returnRecord.submit}>
                <Button loading={action.isPending} onClick={() => action.mutate(returnsApi.submit)}>Submit</Button>
              </Can>
            )}
            {actions.canApprove && (
              <Can code={PERMISSIONS.returnRecord.approve}>
                <Button loading={action.isPending} onClick={() => action.mutate(returnsApi.approve)}>Approve</Button>
              </Can>
            )}
            {actions.canReceive && (
              <Can code={PERMISSIONS.returnRecord.receive}>
                <Button loading={action.isPending} onClick={() => action.mutate(returnsApi.receive)}>Mark Received</Button>
              </Can>
            )}
            {actions.canComplete && (
              <Can code={PERMISSIONS.returnRecord.complete}>
                <Button loading={action.isPending} onClick={() => action.mutate(returnsApi.complete)}>Complete &amp; Refund</Button>
              </Can>
            )}
            {actions.canReject && (
              <Can code={PERMISSIONS.returnRecord.reject}>
                <Button variant="outline" onClick={() => setRejecting(true)}>Reject</Button>
              </Can>
            )}
            {actions.canCancel && (
              <Can code={PERMISSIONS.returnRecord.cancel}>
                <Button variant="danger" onClick={() => setConfirming("cancel")}>Cancel</Button>
              </Can>
            )}
            {actions.canDelete && (
              <Can code={PERMISSIONS.returnRecord.create}>
                <Button variant="ghost" onClick={() => setConfirming("delete")}>Delete</Button>
              </Can>
            )}
          </div>
        }
      />

      <Card>
        <CardBody className="grid grid-cols-2 gap-4 sm:grid-cols-4">
          <Field label="Sales Order" value={ret.sales_order_number} />
          <Field label="Warehouse" value={ret.warehouse_name} />
          <Field label="Requested By" value={ret.requested_by_email ?? "-"} />
          <Field label="Created" value={formatDateTime(ret.created_at)} />
          {ret.rejection_reason && <Field label="Rejection Reason" value={ret.rejection_reason} />}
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
                <th className="py-1.5">Reason</th>
                <th className="py-1.5">Restockable</th>
                <th className="py-1.5">Refund</th>
                {actions.canEditLines && <th className="py-1.5" />}
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-100">
              {ret.lines.map((l) => (
                <tr key={l.id}>
                  <td className="py-1.5">{l.product_name} <span className="ml-1 text-xs text-slate-400">{l.sku}</span></td>
                  <td className="py-1.5">{l.quantity}</td>
                  <td className="py-1.5">{l.reason_name}</td>
                  <td className="py-1.5">{l.is_restockable ? "Yes" : "No"}</td>
                  <td className="py-1.5">{formatMoney(l.refund_amount)}</td>
                  {actions.canEditLines && (
                    <td className="py-1.5 text-right">
                      <button type="button" onClick={() => removeLine.mutate(l.id)} className="text-slate-400 hover:text-danger-600">
                        <Trash2 className="h-4 w-4" />
                      </button>
                    </td>
                  )}
                </tr>
              ))}
            </tbody>
          </table>
        </CardBody>
      </Card>

      <Card>
        <CardHeader title="Total Refund" />
        <CardBody className="text-right text-lg font-semibold text-slate-900">{formatMoney(ret.total_refund_amount)}</CardBody>
      </Card>

      <ConfirmDialog
        open={confirming === "cancel"}
        title="Cancel this return?"
        description="This return will be marked cancelled and can no longer be processed."
        confirmLabel="Cancel Return"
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
        title="Reject this return"
        footer={
          <>
            <Button variant="outline" onClick={() => setRejecting(false)}>Cancel</Button>
            <Button variant="danger" disabled={!rejectReason.trim()} loading={reject.isPending} onClick={() => reject.mutate()}>
              Reject Return
            </Button>
          </>
        }
      >
        <Textarea label="Reason" required value={rejectReason} onChange={(e) => setRejectReason(e.target.value)} />
      </Modal>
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
