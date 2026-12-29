import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { Plus } from "lucide-react";
import { useState } from "react";
import { useNavigate, useParams } from "react-router-dom";

import { expensesApi } from "@/api/services/expenses";
import { paymentMethodsApi } from "@/api/services/payments";
import { Alert } from "@/components/ui/Alert";
import { Button } from "@/components/ui/Button";
import { Card, CardBody, CardHeader } from "@/components/ui/Card";
import { Fact } from "@/components/ui/Fact";
import { Amount } from "@/components/ui/Figures";
import { MoreMenu } from "@/components/ui/MoreMenu";
import { ConfirmDialog } from "@/components/ui/ConfirmDialog";
import { Input, Select, Textarea } from "@/components/ui/Field";
import { Modal } from "@/components/ui/Modal";
import { FullPageSpinner } from "@/components/layout/FullPageSpinner";
import { PageHeader } from "@/components/layout/PageHeader";
import { StatusBadge } from "@/components/ui/StatusBadge";
import { useToast } from "@/components/ui/ToastProvider";
import { NoneYet } from "@/components/ui/NoneYet";
import { Can } from "@/permissions/Can";
import { useCan } from "@/permissions/useCan";
import { PERMISSIONS } from "@/constants/permissions";
import { friendlyErrorMessage } from "@/utils/apiError";
import { formatDate, formatMoney } from "@/utils/format";
import type { ExpenseAttachmentInput } from "@/types/expenses";

function availableActions(status: string) {
  return {
    canEdit: status === "draft" || status === "rejected",
    canSubmit: status === "draft" || status === "rejected",
    canApprove: status === "submitted",
    canReject: status === "submitted",
    canPay: status === "approved",
    canCancel: ["draft", "submitted", "approved", "rejected"].includes(status),
  };
}

export function ExpenseDetailPage() {
  const { id } = useParams();
  const navigate = useNavigate();
  const queryClient = useQueryClient();
  const { push } = useToast();
  const { can } = useCan();
  const [rejecting, setRejecting] = useState(false);
  const [rejectReason, setRejectReason] = useState("");
  const [payModalOpen, setPayModalOpen] = useState(false);
  const [cancelling, setCancelling] = useState(false);
  const [attachmentModalOpen, setAttachmentModalOpen] = useState(false);

  const { data: expense, isLoading } = useQuery({ queryKey: ["expenses", id], queryFn: () => expensesApi.get(id!) });
  const invalidate = () => {
    void queryClient.invalidateQueries({ queryKey: ["expenses", id] });
    void queryClient.invalidateQueries({ queryKey: ["expenses"] });
  };

  const action = useMutation({
    mutationFn: (fn: (id: string) => Promise<unknown>) => fn(id!),
    onSuccess: () => {
      invalidate();
      push({ variant: "success", title: "Expense updated" });
      setCancelling(false);
    },
    onError: (err) => push({ variant: "error", title: "Couldn't update expense", description: friendlyErrorMessage(err) }),
  });

  const reject = useMutation({
    mutationFn: () => expensesApi.reject(id!, rejectReason),
    onSuccess: () => {
      invalidate();
      push({ variant: "success", title: "Expense rejected" });
      setRejecting(false);
      setRejectReason("");
    },
    onError: (err) => push({ variant: "error", title: "Couldn't reject expense", description: friendlyErrorMessage(err) }),
  });

  if (isLoading || !expense) return <FullPageSpinner />;
  const actions = availableActions(expense.status);

  return (
    <div className="flex flex-col gap-4">
      <PageHeader
        title={expense.expense_number}
        breadcrumbs={[{ label: "Expenses", to: "/app/expenses" }, { label: expense.expense_number }]}
        action={
          <div className="flex flex-wrap items-center gap-2">
            <StatusBadge value={expense.status} />
            {actions.canEdit && <Can code={PERMISSIONS.expense.update}><Button variant="outline" onClick={() => navigate(`/app/expenses/${expense.id}/edit`)}>Edit</Button></Can>}
            {actions.canSubmit && <Can code={PERMISSIONS.expense.submit}><Button loading={action.isPending} onClick={() => action.mutate(expensesApi.submit)}>Send for approval</Button></Can>}
            {actions.canApprove && <Can code={PERMISSIONS.expense.approve}><Button loading={action.isPending} onClick={() => action.mutate(expensesApi.approve)}>Approve</Button></Can>}
            {actions.canReject && <Can code={PERMISSIONS.expense.reject}><Button variant="outline" onClick={() => setRejecting(true)}>Reject</Button></Can>}
            {actions.canPay && <Can code={PERMISSIONS.expense.pay}><Button onClick={() => setPayModalOpen(true)}>Mark as paid</Button></Can>}
            <MoreMenu actions={[actions.canCancel && can(PERMISSIONS.expense.cancel) && { label: "Cancel expense", danger: true, onClick: () => setCancelling(true) }]} />
          </div>
        }
      />

      {expense.rejection_reason && <Alert variant="danger" title="Not approved">{expense.rejection_reason}</Alert>}

      <Card className="grid md:grid-cols-[18rem_1fr]">
        <div className="border-b border-slate-200 px-5 py-5 md:border-r md:border-b-0">
          <p className="text-[13px] text-slate-500">Total</p>
          <p className="wide mt-1 text-3xl leading-tight font-semibold text-slate-900">
            <Amount>{formatMoney(expense.total_amount, expense.currency)}</Amount>
          </p>
          {Number(expense.tax_amount) > 0 && (
            <p className="mt-2 text-[13px] text-slate-500">
              {formatMoney(expense.subtotal, expense.currency)} and {formatMoney(expense.tax_amount, expense.currency)} tax
            </p>
          )}
        </div>
        <div className="grid grid-cols-2 gap-x-6 gap-y-5 px-5 py-5 lg:grid-cols-3">
          <Fact label="What for" value={expense.category_name} />
          <Fact label="Paid to" value={expense.payee_name ?? ""} />
          <Fact label="Date" value={formatDate(expense.expense_date)} />
          <Fact label="Paid with" value={expense.payment_method_name ?? ""} />
          <Fact label="Branch" value={expense.branch_name ?? ""} />
          <Fact label="Bill number" value={expense.reference_number} />
          <Fact label="Written down by" value={expense.created_by_email ?? ""} />
        </div>
      </Card>

      <Card>
        <CardHeader title="Receipts and bills" action={<Can code={PERMISSIONS.expenseAttachment.upload}><Button size="sm" variant="outline" onClick={() => setAttachmentModalOpen(true)}><Plus className="h-4 w-4" /> Add a file</Button></Can>} />
        <CardBody>
          {!expense.attachments.length ? (
            <NoneYet>No receipt added yet.</NoneYet>
          ) : (
            <ul className="flex flex-col gap-1.5 text-sm">
              {expense.attachments.map((a) => (
                <li key={a.id}>
                  <a href={a.file_url} target="_blank" rel="noreferrer" className="text-brand-600 hover:underline">{a.description || a.file_name || "Attachment"}</a>
                </li>
              ))}
            </ul>
          )}
        </CardBody>
      </Card>

      {expense.notes && (
        <Card>
          <CardHeader title="Notes" />
          <CardBody className="text-sm text-slate-700">{expense.notes}</CardBody>
        </Card>
      )}

      <ConfirmDialog
        open={cancelling}
        title="Cancel this expense?"
        description="This cannot be undone."
        confirmLabel="Cancel the expense"
        loading={action.isPending}
        onCancel={() => setCancelling(false)}
        onConfirm={() => action.mutate(expensesApi.cancel)}
      />

      <Modal
        open={rejecting}
        onClose={() => setRejecting(false)}
        title="Reject this expense"
        footer={<><Button variant="outline" onClick={() => setRejecting(false)}>Cancel</Button><Button variant="danger" disabled={!rejectReason.trim()} loading={reject.isPending} onClick={() => reject.mutate()}>Reject it</Button></>}
      >
        <Textarea label="Reason" required value={rejectReason} onChange={(e) => setRejectReason(e.target.value)} />
      </Modal>

      {payModalOpen && (
        <PayExpenseModal
          expenseId={expense.id}
          onClose={() => setPayModalOpen(false)}
          onDone={() => {
            invalidate();
            setPayModalOpen(false);
          }}
        />
      )}

      {attachmentModalOpen && (
        <AddAttachmentModal
          expenseId={expense.id}
          onClose={() => setAttachmentModalOpen(false)}
          onAdded={() => {
            invalidate();
            setAttachmentModalOpen(false);
          }}
        />
      )}
    </div>
  );
}

function PayExpenseModal({ expenseId, onClose, onDone }: { expenseId: string; onClose: () => void; onDone: () => void }) {
  const { push } = useToast();
  const { data: methods } = useQuery({ queryKey: ["payment-methods", "active"], queryFn: () => paymentMethodsApi.list({ is_active: true, page_size: 100 }) });
  const [methodId, setMethodId] = useState("");
  const [reference, setReference] = useState("");

  const mutation = useMutation({
    mutationFn: () => expensesApi.pay(expenseId, { payment_method_id: methodId || undefined, payment_reference: reference }),
    onSuccess: () => {
      onDone();
      push({ variant: "success", title: "Marked as paid" });
    },
    onError: (err) => push({ variant: "error", title: "Couldn't save it", description: friendlyErrorMessage(err) }),
  });

  return (
    <Modal open onClose={onClose} title="Paid" footer={<><Button variant="outline" onClick={onClose}>Cancel</Button><Button loading={mutation.isPending} onClick={() => mutation.mutate()}>Mark as paid</Button></>}>
      <div className="flex flex-col gap-4">
        <Select label="How did you pay?" placeholder="Choose a way to pay" options={(methods?.results ?? []).map((m) => ({ value: m.id, label: m.name }))} value={methodId} onChange={(e) => setMethodId(e.target.value)} />
        <Input label="Number on the slip" hint="Bank or wallet reference, if there is one" value={reference} onChange={(e) => setReference(e.target.value)} />
      </div>
    </Modal>
  );
}

function AddAttachmentModal({ expenseId, onClose, onAdded }: { expenseId: string; onClose: () => void; onAdded: () => void }) {
  const { push } = useToast();
  const [form, setForm] = useState<ExpenseAttachmentInput>({ file_url: "", description: "" });
  const mutation = useMutation({
    mutationFn: () => expensesApi.addAttachment(expenseId, form),
    onSuccess: () => { onAdded(); push({ variant: "success", title: "Paper added" }); },
    onError: (err) => push({ variant: "error", title: "Couldn't add it", description: friendlyErrorMessage(err) }),
  });
  return (
    <Modal open onClose={onClose} title="Add a paper" footer={<><Button variant="outline" onClick={onClose}>Cancel</Button><Button disabled={!form.file_url} loading={mutation.isPending} onClick={() => mutation.mutate()}>Add</Button></>}>
      <div className="flex flex-col gap-4">
        <Input label="Link to the file" type="url" placeholder="https://" hint="A photo of the bill in Google Drive, for example" required value={form.file_url} onChange={(e) => setForm((f) => ({ ...f, file_url: e.target.value }))} />
        <Input label="What it is" placeholder="Bill from the landlord" value={form.description} onChange={(e) => setForm((f) => ({ ...f, description: e.target.value }))} />
      </div>
    </Modal>
  );
}
