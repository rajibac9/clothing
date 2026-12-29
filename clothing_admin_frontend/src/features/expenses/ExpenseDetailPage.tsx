import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { Plus } from "lucide-react";
import { useState } from "react";
import { useNavigate, useParams } from "react-router-dom";

import { expensesApi } from "@/api/services/expenses";
import { paymentMethodsApi } from "@/api/services/payments";
import { Badge } from "@/components/ui/Badge";
import { Button } from "@/components/ui/Button";
import { Card, CardBody, CardHeader } from "@/components/ui/Card";
import { ConfirmDialog } from "@/components/ui/ConfirmDialog";
import { Input, Select, Textarea } from "@/components/ui/Field";
import { Modal } from "@/components/ui/Modal";
import { FullPageSpinner } from "@/components/layout/FullPageSpinner";
import { PageHeader } from "@/components/layout/PageHeader";
import { useToast } from "@/components/ui/ToastProvider";
import { Can } from "@/permissions/Can";
import { PERMISSIONS } from "@/constants/permissions";
import { friendlyErrorMessage } from "@/utils/apiError";
import { formatDate, formatMoney } from "@/utils/format";
import { statusVariant } from "@/utils/statusVariant";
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
          <div className="flex items-center gap-2">
            <Badge status={statusVariant(expense.status)}>{expense.status}</Badge>
            {actions.canEdit && <Can code={PERMISSIONS.expense.update}><Button variant="outline" onClick={() => navigate(`/app/expenses/${expense.id}/edit`)}>Edit</Button></Can>}
            {actions.canSubmit && <Can code={PERMISSIONS.expense.submit}><Button loading={action.isPending} onClick={() => action.mutate(expensesApi.submit)}>Submit</Button></Can>}
            {actions.canApprove && <Can code={PERMISSIONS.expense.approve}><Button loading={action.isPending} onClick={() => action.mutate(expensesApi.approve)}>Approve</Button></Can>}
            {actions.canReject && <Can code={PERMISSIONS.expense.reject}><Button variant="outline" onClick={() => setRejecting(true)}>Reject</Button></Can>}
            {actions.canPay && <Can code={PERMISSIONS.expense.pay}><Button onClick={() => setPayModalOpen(true)}>Mark Paid</Button></Can>}
            {actions.canCancel && <Can code={PERMISSIONS.expense.cancel}><Button variant="danger" onClick={() => setCancelling(true)}>Cancel</Button></Can>}
          </div>
        }
      />

      <Card>
        <CardBody className="grid grid-cols-2 gap-4 sm:grid-cols-4">
          <Field label="Category" value={expense.category_name} />
          <Field label="Payee" value={expense.payee_name ?? "-"} />
          <Field label="Branch" value={expense.branch_name ?? "-"} />
          <Field label="Date" value={formatDate(expense.expense_date)} />
          <Field label="Reference" value={expense.reference_number || "-"} />
          <Field label="Payment Method" value={expense.payment_method_name ?? "-"} />
          <Field label="Created By" value={expense.created_by_email ?? "-"} />
          {expense.rejection_reason && <Field label="Rejection Reason" value={expense.rejection_reason} />}
        </CardBody>
      </Card>

      <Card>
        <CardHeader title="Amount" />
        <CardBody className="ml-auto flex w-full max-w-xs flex-col gap-1.5 sm:w-72">
          <Row label="Subtotal" value={formatMoney(expense.subtotal, expense.currency)} />
          {Number(expense.tax_amount) > 0 && <Row label="Tax" value={formatMoney(expense.tax_amount, expense.currency)} />}
          <Row label="Total" value={formatMoney(expense.total_amount, expense.currency)} bold />
        </CardBody>
      </Card>

      <Card>
        <CardHeader title="Attachments" action={<Can code={PERMISSIONS.expenseAttachment.upload}><Button size="sm" onClick={() => setAttachmentModalOpen(true)}><Plus className="h-4 w-4" /> Add Attachment</Button></Can>} />
        <CardBody>
          {!expense.attachments.length ? (
            <p className="py-6 text-center text-sm text-slate-500">No attachments (receipts, invoices) uploaded yet.</p>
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
        confirmLabel="Cancel Expense"
        loading={action.isPending}
        onCancel={() => setCancelling(false)}
        onConfirm={() => action.mutate(expensesApi.cancel)}
      />

      <Modal
        open={rejecting}
        onClose={() => setRejecting(false)}
        title="Reject this expense"
        footer={<><Button variant="outline" onClick={() => setRejecting(false)}>Cancel</Button><Button variant="danger" disabled={!rejectReason.trim()} loading={reject.isPending} onClick={() => reject.mutate()}>Reject Expense</Button></>}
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
      push({ variant: "success", title: "Expense marked paid" });
    },
    onError: (err) => push({ variant: "error", title: "Couldn't mark paid", description: friendlyErrorMessage(err) }),
  });

  return (
    <Modal open onClose={onClose} title="Mark Expense Paid" footer={<><Button variant="outline" onClick={onClose}>Cancel</Button><Button loading={mutation.isPending} onClick={() => mutation.mutate()}>Confirm</Button></>}>
      <div className="flex flex-col gap-4">
        <Select label="Payment Method" placeholder="Select method" options={(methods?.results ?? []).map((m) => ({ value: m.id, label: m.name }))} value={methodId} onChange={(e) => setMethodId(e.target.value)} />
        <Input label="Payment Reference" value={reference} onChange={(e) => setReference(e.target.value)} />
      </div>
    </Modal>
  );
}

function AddAttachmentModal({ expenseId, onClose, onAdded }: { expenseId: string; onClose: () => void; onAdded: () => void }) {
  const { push } = useToast();
  const [form, setForm] = useState<ExpenseAttachmentInput>({ file_url: "", description: "" });
  const mutation = useMutation({
    mutationFn: () => expensesApi.addAttachment(expenseId, form),
    onSuccess: () => { onAdded(); push({ variant: "success", title: "Attachment added" }); },
    onError: (err) => push({ variant: "error", title: "Couldn't add attachment", description: friendlyErrorMessage(err) }),
  });
  return (
    <Modal open onClose={onClose} title="Add Attachment" footer={<><Button variant="outline" onClick={onClose}>Cancel</Button><Button disabled={!form.file_url} loading={mutation.isPending} onClick={() => mutation.mutate()}>Add</Button></>}>
      <div className="flex flex-col gap-4">
        <Input label="File URL" required value={form.file_url} onChange={(e) => setForm((f) => ({ ...f, file_url: e.target.value }))} />
        <Input label="Description" value={form.description} onChange={(e) => setForm((f) => ({ ...f, description: e.target.value }))} />
      </div>
    </Modal>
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
