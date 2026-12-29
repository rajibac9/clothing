import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { Banknote, FileText, Pencil, Phone, Plus } from "lucide-react";
import { useState } from "react";
import { useNavigate, useParams } from "react-router-dom";

import { emergencyContactsApi, employeeAddressesApi, employeeDocumentsApi, employeesApi } from "@/api/services/employees";
import { FullPageSpinner } from "@/components/layout/FullPageSpinner";
import { PageHeader } from "@/components/layout/PageHeader";
import { AddressesPanel } from "@/components/patterns/AddressesPanel";
import { Panel } from "@/components/patterns/Panel";
import { Button } from "@/components/ui/Button";
import { Card, CardBody } from "@/components/ui/Card";
import { ConfirmDialog } from "@/components/ui/ConfirmDialog";
import { Fact } from "@/components/ui/Fact";
import { Input, Select, Textarea } from "@/components/ui/Field";
import { Modal } from "@/components/ui/Modal";
import { MoreMenu } from "@/components/ui/MoreMenu";
import { RemoveButton } from "@/components/ui/RemoveButton";
import { StatusBadge } from "@/components/ui/StatusBadge";
import { Tabs } from "@/components/ui/Tabs";
import { useToast } from "@/components/ui/ToastProvider";
import { PERMISSIONS } from "@/constants/permissions";
import { useUrlState } from "@/hooks/useUrlState";
import { Can } from "@/permissions/Can";
import { useCan } from "@/permissions/useCan";
import type { EmergencyContactInput, EmployeeCompensationInput, EmployeeDocumentInput } from "@/types/employees";
import { friendlyErrorMessage } from "@/utils/apiError";
import { formatDate, formatMoney } from "@/utils/format";
import { statusLabel } from "@/utils/statusVariant";
import { stillUsed } from "@/utils/stillUsed";

const PAPERS = [
  { value: "id_proof", label: "Citizenship or ID" },
  { value: "contract", label: "Contract" },
  { value: "certificate", label: "Certificate" },
  { value: "other", label: "Something else" },
];

function availableActions(status: string) {
  return {
    canActivate: status === "suspended",
    canSuspend: status === "active",
    canEndEmployment: status === "active" || status === "suspended",
  };
}

export function EmployeeDetailPage() {
  const { id } = useParams();
  const navigate = useNavigate();
  const queryClient = useQueryClient();
  const { push } = useToast();
  const { can } = useCan();
  const [tab, setTab] = useUrlState("tab", "details", "list");
  const [suspendConfirm, setSuspendConfirm] = useState(false);
  const [adding, setAdding] = useState<"pay" | "contact" | "document" | null>(null);
  const [endModal, setEndModal] = useState<"terminate" | "resign" | "retire" | null>(null);

  const { data: employee, isLoading } = useQuery({ queryKey: ["employees", id], queryFn: () => employeesApi.get(id!) });
  const { data: compensation } = useQuery({
    queryKey: ["employee-compensation", id],
    queryFn: () => employeesApi.compensationHistory(id!, { page_size: 20 }),
    enabled: tab === "pay",
  });

  const invalidate = () => void queryClient.invalidateQueries({ queryKey: ["employees", id] });

  const activate = useMutation({
    mutationFn: () => employeesApi.activate(id!),
    onSuccess: () => {
      invalidate();
      void queryClient.invalidateQueries({ queryKey: ["employees"] });
      push({ variant: "success", title: "They can work again" });
    },
    onError: (err) => push({ variant: "error", title: "Couldn't change it", description: friendlyErrorMessage(err) }),
  });

  const suspend = useMutation({
    mutationFn: () => employeesApi.suspend(id!),
    onSuccess: () => {
      invalidate();
      void queryClient.invalidateQueries({ queryKey: ["employees"] });
      push({ variant: "success", title: "Work paused" });
      setSuspendConfirm(false);
    },
    onError: (err) => push({ variant: "error", title: "Couldn't change it", description: friendlyErrorMessage(err) }),
  });

  const remove = useMutation({
    mutationFn: (run: () => Promise<void>) => run(),
    onSuccess: () => {
      invalidate();
      push({ variant: "success", title: "Removed" });
    },
    onError: (err) => push({ variant: "error", title: "Couldn't remove it", description: friendlyErrorMessage(err) }),
  });

  if (isLoading || !employee) return <FullPageSpinner />;
  const actions = availableActions(employee.employment_status);

  const name = employee.display_name || employee.full_name;
  const phone = employee.mobile_phone || employee.phone;
  const contacts = stillUsed(employee.emergency_contacts);
  const mayEnd = actions.canEndEmployment && can(PERMISSIONS.employee.terminate);

  return (
    <div className="flex flex-col gap-5">
      <PageHeader
        title={name}
        breadcrumbs={[{ label: "Employees", to: "/app/employees" }, { label: name }]}
        description={
          <span className="flex flex-wrap items-center gap-x-2.5 gap-y-1">
            <StatusBadge value={employee.employment_status} />
            {employee.position_name && <span>{employee.position_name}</span>}
            {phone && (
              <a href={`tel:${phone}`} className="hover:text-slate-900 hover:underline">
                {phone}
              </a>
            )}
          </span>
        }
        action={
          <>
            <Can code={PERMISSIONS.employee.update}>
              <Button variant="outline" onClick={() => navigate(`/app/employees/${employee.id}/edit`)}>
                <Pencil className="h-4 w-4" /> Edit
              </Button>
            </Can>
            {actions.canActivate && (
              <Can code={PERMISSIONS.employee.activate}>
                <Button loading={activate.isPending} onClick={() => activate.mutate()}>
                  Let them work again
                </Button>
              </Can>
            )}
            <MoreMenu
              actions={[
                actions.canSuspend && can(PERMISSIONS.employee.suspend) && { label: "Pause their work", onClick: () => setSuspendConfirm(true) },
                mayEnd && { label: "They resigned", onClick: () => setEndModal("resign") },
                mayEnd && { label: "They retired", onClick: () => setEndModal("retire") },
                mayEnd && { label: "End their job", danger: true, onClick: () => setEndModal("terminate") },
              ]}
            />
          </>
        }
      />

      <Tabs
        items={[
          { key: "details", label: "Details" },
          { key: "pay", label: "Pay" },
          { key: "contacts", label: "Emergency", count: contacts.length },
          { key: "documents", label: "Papers", count: employee.documents?.length },
          { key: "addresses", label: "Addresses", count: stillUsed(employee.addresses).length },
        ]}
        active={tab}
        onChange={setTab}
      />

      {tab === "details" && (
        <Card>
          <CardBody className="grid grid-cols-2 gap-x-4 gap-y-5 sm:grid-cols-3">
            <Fact label="Job" value={employee.position_name ?? ""} />
            <Fact label="Department" value={employee.department_name ?? ""} />
            <Fact label="Reports to" value={employee.manager_name ?? ""} />
            <Fact label="Branch" value={employee.branch_name ?? ""} />
            <Fact label="Warehouse" value={employee.warehouse_name ?? ""} />
            <Fact label="Works" value={statusLabel(employee.employment_type)} />
            <Fact label="Started" value={formatDate(employee.hire_date)} />
            <Fact label="Phone" value={employee.phone || employee.mobile_phone} />
            <Fact label="Email" value={employee.email} />
            <Fact label="Staff number" value={employee.employee_number} />
            {employee.termination_date && <Fact label="Left" value={formatDate(employee.termination_date)} />}
            {employee.termination_reason && <Fact label="Why they left" value={employee.termination_reason} />}
          </CardBody>
        </Card>
      )}

      {tab === "pay" && (
        <Can code={PERMISSIONS.employeeCompensation.view} fallback={<p className="text-sm text-slate-500">You don&rsquo;t have access to pay.</p>}>
          <Panel
            title="Pay"
            description="A raise is a new line. Older lines stay, so you can see what was paid when."
            icon={Banknote}
            rows={compensation?.results}
            empty={{ title: "No pay written down yet" }}
            action={
              <Can code={PERMISSIONS.employeeCompensation.create}>
                <Button size="sm" variant="outline" onClick={() => setAdding("pay")}>
                  <Plus className="h-4 w-4" /> {compensation?.results.length ? "Change pay" : "Write down pay"}
                </Button>
              </Can>
            }
          >
            <ul className="divide-y divide-slate-100">
              {compensation?.results.map((line) => (
                <li key={line.id} className="flex flex-wrap items-baseline justify-between gap-x-6 gap-y-1 py-3">
                  <span className={line.is_active ? "wide text-xl font-semibold text-slate-900" : "text-sm text-slate-500"}>{formatMoney(line.base_salary, line.currency)}</span>
                  <span className="text-[13px] text-slate-500">
                    {line.is_active ? `Now, since ${formatDate(line.effective_from)}` : `${formatDate(line.effective_from)} to ${line.effective_to ? formatDate(line.effective_to) : "the next line"}`}
                  </span>
                </li>
              ))}
            </ul>
          </Panel>
        </Can>
      )}

      {tab === "contacts" && (
        <Panel
          title="Who to call in an emergency"
          icon={Phone}
          rows={contacts}
          empty={{ title: "Nobody to call yet" }}
          action={
            <Can code={PERMISSIONS.emergencyContact.create}>
              <Button size="sm" variant="outline" onClick={() => setAdding("contact")}>
                <Plus className="h-4 w-4" /> Add person
              </Button>
            </Can>
          }
        >
          <ul className="divide-y divide-slate-100">
            {contacts.map((person) => (
              <li key={person.id} className="flex items-center gap-4 py-3 text-sm">
                <div className="min-w-0 flex-1">
                  <p className="font-medium text-slate-900">{person.name}</p>
                  {person.relationship && <p className="text-[13px] text-slate-500">{person.relationship}</p>}
                </div>
                {person.phone && (
                  <a href={`tel:${person.phone}`} className="text-slate-600 hover:text-slate-900 hover:underline">
                    {person.phone}
                  </a>
                )}
                <Can code={PERMISSIONS.emergencyContact.delete}>
                  <RemoveButton what={person.name} onRemove={() => remove.mutate(() => emergencyContactsApi.remove(person.id))} />
                </Can>
              </li>
            ))}
          </ul>
        </Panel>
      )}

      {tab === "documents" && (
        <Panel
          title="Papers"
          description="Links to citizenship copies, contracts and certificates."
          icon={FileText}
          rows={employee.documents ?? []}
          empty={{ title: "No papers yet", description: "Link to a citizenship copy, a contract or a certificate." }}
          action={
            <Can code={PERMISSIONS.employeeDocument.upload}>
              <Button size="sm" variant="outline" onClick={() => setAdding("document")}>
                <Plus className="h-4 w-4" /> Add paper
              </Button>
            </Can>
          }
        >
          <ul className="divide-y divide-slate-100">
            {(employee.documents ?? []).map((d) => (
              <li key={d.id} className="flex items-center gap-4 py-3 text-sm">
                <FileText aria-hidden className="h-4 w-4 shrink-0 text-slate-400" />
                <div className="min-w-0 flex-1">
                  <a href={d.file_url} target="_blank" rel="noreferrer" className="font-medium text-slate-900 hover:underline">
                    {d.title || d.file_name || "Paper"}
                  </a>
                  <p className="text-[13px] text-slate-500">{[PAPERS.find((x) => x.value === d.document_type)?.label ?? statusLabel(d.document_type), d.expiry_date && `runs out ${formatDate(d.expiry_date)}`].filter(Boolean).join(", ")}</p>
                </div>
                <Can code={PERMISSIONS.employeeDocument.delete}>
                  <RemoveButton what={d.title || d.file_name || "this paper"} onRemove={() => remove.mutate(() => employeeDocumentsApi.remove(d.id))} />
                </Can>
              </li>
            ))}
          </ul>
        </Panel>
      )}

      {tab === "addresses" && (
        <AddressesPanel
          addresses={employee.addresses ?? []}
          types={[
            { value: "home", label: "Where they live" },
            { value: "permanent", label: "Permanent address" },
            { value: "other", label: "Something else" },
          ]}
          permissions={PERMISSIONS.employeeAddress}
          add={(form) => employeesApi.addAddress(employee.id, form)}
          remove={employeeAddressesApi.remove}
          onChanged={invalidate}
        />
      )}

      <ConfirmDialog
        open={suspendConfirm}
        title="Pause their work?"
        description="You can let them work again any time. Their login is not touched: see Settings, Team."
        loading={suspend.isPending}
        onCancel={() => setSuspendConfirm(false)}
        onConfirm={() => suspend.mutate()}
      />

      {endModal && (
        <EndEmploymentModal
          employeeId={employee.id}
          action={endModal}
          onClose={() => setEndModal(null)}
          onDone={() => {
            invalidate();
            void queryClient.invalidateQueries({ queryKey: ["employees"] });
            setEndModal(null);
          }}
        />
      )}

      {adding === "contact" && <AddContactModal employeeId={employee.id} onClose={() => setAdding(null)} onAdded={() => { invalidate(); setAdding(null); }} />}
      {adding === "document" && <AddDocumentModal employeeId={employee.id} onClose={() => setAdding(null)} onAdded={() => { invalidate(); setAdding(null); }} />}
      {adding === "pay" && (
        <AddCompensationModal
          employeeId={employee.id}
          onClose={() => setAdding(null)}
          onAdded={() => {
            void queryClient.invalidateQueries({ queryKey: ["employee-compensation", id] });
            setAdding(null);
          }}
        />
      )}
    </div>
  );
}

function EndEmploymentModal({ employeeId, action, onClose, onDone }: { employeeId: string; action: "terminate" | "resign" | "retire"; onClose: () => void; onDone: () => void }) {
  const { push } = useToast();
  const [reason, setReason] = useState("");
  const [date, setDate] = useState("");
  const titles = { terminate: "End their job", resign: "They resigned", retire: "They retired" };

  const mutation = useMutation({
    mutationFn: () => {
      const input = { termination_date: date || undefined, termination_reason: reason };
      if (action === "terminate") return employeesApi.terminate(employeeId, { ...input, termination_reason: reason });
      if (action === "resign") return employeesApi.resign(employeeId, input);
      return employeesApi.retire(employeeId, input);
    },
    onSuccess: () => {
      onDone();
      push({ variant: "success", title: "Saved" });
    },
    onError: (err) => push({ variant: "error", title: "Couldn't save it", description: friendlyErrorMessage(err) }),
  });

  return (
    <Modal
      open
      onClose={onClose}
      title={titles[action]}
      footer={<><Button variant="outline" onClick={onClose}>Cancel</Button><Button variant="danger" disabled={action === "terminate" && !reason} loading={mutation.isPending} onClick={() => mutation.mutate()}>Save</Button></>}
    >
      <div className="flex flex-col gap-4">
        <Input label="Last day" type="date" value={date} onChange={(e) => setDate(e.target.value)} hint="Leave it empty for today" />
        <Textarea label="Reason" required={action === "terminate"} value={reason} onChange={(e) => setReason(e.target.value)} />
      </div>
    </Modal>
  );
}

function AddContactModal({ employeeId, onClose, onAdded }: { employeeId: string; onClose: () => void; onAdded: () => void }) {
  const { push } = useToast();
  const [form, setForm] = useState<EmergencyContactInput>({ name: "", relationship: "", phone: "", is_primary: false });
  const mutation = useMutation({
    mutationFn: () => employeesApi.addEmergencyContact(employeeId, form),
    onSuccess: () => { onAdded(); push({ variant: "success", title: "Person added" }); },
    onError: (err) => push({ variant: "error", title: "Couldn't add them", description: friendlyErrorMessage(err) }),
  });
  return (
    <Modal open onClose={onClose} title="Add somebody to call" footer={<><Button variant="outline" onClick={onClose}>Cancel</Button><Button disabled={!form.name} loading={mutation.isPending} onClick={() => mutation.mutate()}>Add</Button></>}>
      <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
        <Input label="Name" required value={form.name} onChange={(e) => setForm((f) => ({ ...f, name: e.target.value }))} />
        <Input label="Who they are" placeholder="Mother, husband, friend" value={form.relationship} onChange={(e) => setForm((f) => ({ ...f, relationship: e.target.value }))} />
        <Input label="Phone" value={form.phone} onChange={(e) => setForm((f) => ({ ...f, phone: e.target.value }))} />
      </div>
    </Modal>
  );
}

function AddDocumentModal({ employeeId, onClose, onAdded }: { employeeId: string; onClose: () => void; onAdded: () => void }) {
  const { push } = useToast();
  const [form, setForm] = useState<EmployeeDocumentInput>({ document_type: "other", title: "", file_url: "" });
  const mutation = useMutation({
    mutationFn: () => employeesApi.addDocument(employeeId, form),
    onSuccess: () => { onAdded(); push({ variant: "success", title: "Paper added" }); },
    onError: (err) => push({ variant: "error", title: "Couldn't add it", description: friendlyErrorMessage(err) }),
  });
  return (
    <Modal open onClose={onClose} title="Add a paper" footer={<><Button variant="outline" onClick={onClose}>Cancel</Button><Button disabled={!form.file_url} loading={mutation.isPending} onClick={() => mutation.mutate()}>Add</Button></>}>
      <div className="flex flex-col gap-4">
        <Select label="What it is" options={PAPERS} value={form.document_type} onChange={(e) => setForm((f) => ({ ...f, document_type: e.target.value }))} />
        <Input label="Name" value={form.title} onChange={(e) => setForm((f) => ({ ...f, title: e.target.value }))} />
        <Input label="Link to the file" type="url" placeholder="https://" hint="From Google Drive, for example. Share it only with people who may see it." required value={form.file_url} onChange={(e) => setForm((f) => ({ ...f, file_url: e.target.value }))} />
        <Input label="Runs out on" type="date" value={form.expiry_date ?? ""} onChange={(e) => setForm((f) => ({ ...f, expiry_date: e.target.value || null }))} />
      </div>
    </Modal>
  );
}

function AddCompensationModal({ employeeId, onClose, onAdded }: { employeeId: string; onClose: () => void; onAdded: () => void }) {
  const { push } = useToast();
  const [form, setForm] = useState<EmployeeCompensationInput>({ base_salary: "", currency: "NPR", effective_from: "" });
  const mutation = useMutation({
    mutationFn: () => employeesApi.addCompensation(employeeId, form),
    onSuccess: () => { onAdded(); push({ variant: "success", title: "Pay saved" }); },
    onError: (err) => push({ variant: "error", title: "Couldn't save the pay", description: friendlyErrorMessage(err) }),
  });
  return (
    <Modal open onClose={onClose} title="Change pay" footer={<><Button variant="outline" onClick={onClose}>Cancel</Button><Button disabled={!form.base_salary || !form.effective_from} loading={mutation.isPending} onClick={() => mutation.mutate()}>Save</Button></>}>
      <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
        <Input label="Pay for a month" min="0" type="number" step="0.01" required value={form.base_salary} onChange={(e) => setForm((f) => ({ ...f, base_salary: e.target.value }))} />
        <Input label="From" type="date" required value={form.effective_from} onChange={(e) => setForm((f) => ({ ...f, effective_from: e.target.value }))} />
      </div>
    </Modal>
  );
}
