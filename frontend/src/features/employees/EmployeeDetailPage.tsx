import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { Plus, Star, Trash2 } from "lucide-react";
import { useState } from "react";
import { useNavigate, useParams } from "react-router-dom";

import { emergencyContactsApi, employeeAddressesApi, employeeDocumentsApi, employeesApi } from "@/api/services/employees";
import { Badge } from "@/components/ui/Badge";
import { Button } from "@/components/ui/Button";
import { Card, CardBody, CardHeader } from "@/components/ui/Card";
import { ConfirmDialog } from "@/components/ui/ConfirmDialog";
import { Input, Select, Textarea } from "@/components/ui/Field";
import { Modal } from "@/components/ui/Modal";
import { Tabs } from "@/components/ui/Tabs";
import { FullPageSpinner } from "@/components/layout/FullPageSpinner";
import { PageHeader } from "@/components/layout/PageHeader";
import { useToast } from "@/components/ui/ToastProvider";
import { Can } from "@/permissions/Can";
import { PERMISSIONS } from "@/constants/permissions";
import { friendlyErrorMessage } from "@/utils/apiError";
import { formatDate, formatMoney } from "@/utils/format";
import { statusVariant } from "@/utils/statusVariant";
import type { EmergencyContactInput, EmployeeAddressInput, EmployeeCompensationInput, EmployeeDocumentInput } from "@/types/employees";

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
  const [tab, setTab] = useState("details");
  const [suspendConfirm, setSuspendConfirm] = useState(false);
  const [endModal, setEndModal] = useState<"terminate" | "resign" | "retire" | null>(null);
  const [addressModalOpen, setAddressModalOpen] = useState(false);
  const [contactModalOpen, setContactModalOpen] = useState(false);
  const [documentModalOpen, setDocumentModalOpen] = useState(false);
  const [compensationModalOpen, setCompensationModalOpen] = useState(false);

  const { data: employee, isLoading } = useQuery({ queryKey: ["employees", id], queryFn: () => employeesApi.get(id!) });
  const { data: compensation } = useQuery({
    queryKey: ["employee-compensation", id],
    queryFn: () => employeesApi.compensationHistory(id!, { page_size: 20 }),
    enabled: tab === "compensation",
  });

  const invalidate = () => void queryClient.invalidateQueries({ queryKey: ["employees", id] });

  const activate = useMutation({
    mutationFn: () => employeesApi.activate(id!),
    onSuccess: () => {
      invalidate();
      void queryClient.invalidateQueries({ queryKey: ["employees"] });
      push({ variant: "success", title: "Employee reactivated" });
    },
    onError: (err) => push({ variant: "error", title: "Couldn't reactivate", description: friendlyErrorMessage(err) }),
  });

  const suspend = useMutation({
    mutationFn: () => employeesApi.suspend(id!),
    onSuccess: () => {
      invalidate();
      void queryClient.invalidateQueries({ queryKey: ["employees"] });
      push({ variant: "success", title: "Employee suspended" });
      setSuspendConfirm(false);
    },
    onError: (err) => push({ variant: "error", title: "Couldn't suspend", description: friendlyErrorMessage(err) }),
  });

  const removeAddress = useMutation({
    mutationFn: (addressId: number) => employeeAddressesApi.remove(addressId),
    onSuccess: () => {
      invalidate();
      push({ variant: "success", title: "Address removed" });
    },
    onError: (err) => push({ variant: "error", title: "Couldn't remove address", description: friendlyErrorMessage(err) }),
  });

  const removeContact = useMutation({
    mutationFn: (contactId: number) => emergencyContactsApi.remove(contactId),
    onSuccess: () => {
      invalidate();
      push({ variant: "success", title: "Contact removed" });
    },
    onError: (err) => push({ variant: "error", title: "Couldn't remove contact", description: friendlyErrorMessage(err) }),
  });

  const removeDocument = useMutation({
    mutationFn: (docId: number) => employeeDocumentsApi.remove(docId),
    onSuccess: () => {
      invalidate();
      push({ variant: "success", title: "Document removed" });
    },
    onError: (err) => push({ variant: "error", title: "Couldn't remove document", description: friendlyErrorMessage(err) }),
  });

  if (isLoading || !employee) return <FullPageSpinner />;
  const actions = availableActions(employee.employment_status);

  return (
    <div className="flex flex-col gap-4">
      <PageHeader
        title={employee.display_name || employee.full_name}
        breadcrumbs={[{ label: "Employees", to: "/app/employees" }, { label: employee.display_name || employee.full_name }]}
        action={
          <div className="flex items-center gap-2">
            <Badge status={statusVariant(employee.employment_status)}>{employee.employment_status.replace(/_/g, " ")}</Badge>
            <Can code={PERMISSIONS.employee.update}>
              <Button variant="outline" onClick={() => navigate(`/app/employees/${employee.id}/edit`)}>Edit</Button>
            </Can>
            {actions.canActivate && <Can code={PERMISSIONS.employee.activate}><Button loading={activate.isPending} onClick={() => activate.mutate()}>Reactivate</Button></Can>}
            {actions.canSuspend && <Can code={PERMISSIONS.employee.suspend}><Button variant="outline" onClick={() => setSuspendConfirm(true)}>Suspend</Button></Can>}
            {actions.canEndEmployment && (
              <Can code={PERMISSIONS.employee.terminate}>
                <Select
                  className="h-10 w-auto"
                  placeholder="End Employment..."
                  options={[{ value: "resign", label: "Resignation" }, { value: "retire", label: "Retirement" }, { value: "terminate", label: "Termination" }]}
                  value=""
                  onChange={(e) => setEndModal(e.target.value as "terminate" | "resign" | "retire")}
                />
              </Can>
            )}
          </div>
        }
      />

      <Tabs
        items={[
          { key: "details", label: "Details" },
          { key: "addresses", label: "Addresses", count: employee.addresses?.length },
          { key: "contacts", label: "Emergency Contacts", count: employee.emergency_contacts?.length },
          { key: "documents", label: "Documents", count: employee.documents?.length },
          { key: "compensation", label: "Compensation" },
        ]}
        active={tab}
        onChange={setTab}
      />

      {tab === "details" && (
        <Card>
          <CardHeader title="Employment Details" />
          <CardBody className="grid grid-cols-2 gap-4 sm:grid-cols-3">
            <Field label="Employee #" value={employee.employee_number} />
            <Field label="Email" value={employee.email || "-"} />
            <Field label="Phone" value={employee.phone || employee.mobile_phone || "-"} />
            <Field label="Department" value={employee.department_name ?? "-"} />
            <Field label="Position" value={employee.position_name ?? "-"} />
            <Field label="Manager" value={employee.manager_name ?? "-"} />
            <Field label="Branch" value={employee.branch_name ?? "-"} />
            <Field label="Warehouse" value={employee.warehouse_name ?? "-"} />
            <Field label="Employment Type" value={employee.employment_type.replace(/_/g, " ")} />
            <Field label="Hire Date" value={formatDate(employee.hire_date)} />
            {employee.termination_date && <Field label="End Date" value={formatDate(employee.termination_date)} />}
            {employee.termination_reason && <Field label="End Reason" value={employee.termination_reason} />}
          </CardBody>
        </Card>
      )}

      {tab === "addresses" && (
        <Card>
          <CardHeader title="Addresses" action={<Can code={PERMISSIONS.employeeAddress.create}><Button size="sm" onClick={() => setAddressModalOpen(true)}><Plus className="h-4 w-4" /> Add Address</Button></Can>} />
          <CardBody>
            {!employee.addresses?.length ? (
              <p className="py-6 text-center text-sm text-slate-500">No addresses added yet.</p>
            ) : (
              <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
                {employee.addresses.map((a) => (
                  <div key={a.id} className="rounded-lg border border-slate-200 p-3 text-sm">
                    <div className="flex items-start justify-between">
                      <p className="font-medium text-slate-900">{a.label || a.address_type} {a.is_primary && <Star className="inline h-3.5 w-3.5 text-warning-500" />}</p>
                      <Can code={PERMISSIONS.employeeAddress.delete}>
                        <button type="button" onClick={() => removeAddress.mutate(a.id)} className="text-slate-400 hover:text-danger-600"><Trash2 className="h-4 w-4" /></button>
                      </Can>
                    </div>
                    <p className="text-slate-600">{[a.address_line_1, a.address_line_2, a.city, a.state_province, a.postal_code, a.country].filter(Boolean).join(", ") || "-"}</p>
                  </div>
                ))}
              </div>
            )}
          </CardBody>
        </Card>
      )}

      {tab === "contacts" && (
        <Card>
          <CardHeader title="Emergency Contacts" action={<Can code={PERMISSIONS.emergencyContact.create}><Button size="sm" onClick={() => setContactModalOpen(true)}><Plus className="h-4 w-4" /> Add Contact</Button></Can>} />
          <CardBody>
            {!employee.emergency_contacts?.length ? (
              <p className="py-6 text-center text-sm text-slate-500">No emergency contacts added yet.</p>
            ) : (
              <table className="w-full text-left text-sm">
                <thead className="text-xs uppercase text-slate-400"><tr><th className="py-1.5">Name</th><th className="py-1.5">Relationship</th><th className="py-1.5">Phone</th><th className="py-1.5" /></tr></thead>
                <tbody className="divide-y divide-slate-100">
                  {employee.emergency_contacts.map((c) => (
                    <tr key={c.id}>
                      <td className="py-1.5">{c.name} {c.is_primary && <Star className="inline h-3.5 w-3.5 text-warning-500" />}</td>
                      <td className="py-1.5">{c.relationship || "-"}</td>
                      <td className="py-1.5">{c.phone || "-"}</td>
                      <td className="py-1.5 text-right">
                        <Can code={PERMISSIONS.emergencyContact.delete}>
                          <button type="button" onClick={() => removeContact.mutate(c.id)} className="text-slate-400 hover:text-danger-600"><Trash2 className="h-4 w-4" /></button>
                        </Can>
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            )}
          </CardBody>
        </Card>
      )}

      {tab === "documents" && (
        <Card>
          <CardHeader title="Documents" action={<Can code={PERMISSIONS.employeeDocument.upload}><Button size="sm" onClick={() => setDocumentModalOpen(true)}><Plus className="h-4 w-4" /> Add Document</Button></Can>} />
          <CardBody>
            {!employee.documents?.length ? (
              <p className="py-6 text-center text-sm text-slate-500">No documents uploaded yet.</p>
            ) : (
              <table className="w-full text-left text-sm">
                <thead className="text-xs uppercase text-slate-400"><tr><th className="py-1.5">Title</th><th className="py-1.5">Type</th><th className="py-1.5">Expires</th><th className="py-1.5" /></tr></thead>
                <tbody className="divide-y divide-slate-100">
                  {employee.documents.map((d) => (
                    <tr key={d.id}>
                      <td className="py-1.5"><a href={d.file_url} target="_blank" rel="noreferrer" className="text-brand-600 hover:underline">{d.title || d.file_name || "Document"}</a></td>
                      <td className="py-1.5 capitalize">{d.document_type.replace(/_/g, " ")}</td>
                      <td className="py-1.5">{d.expiry_date ? formatDate(d.expiry_date) : "-"}</td>
                      <td className="py-1.5 text-right">
                        <Can code={PERMISSIONS.employeeDocument.delete}>
                          <button type="button" onClick={() => removeDocument.mutate(d.id)} className="text-slate-400 hover:text-danger-600"><Trash2 className="h-4 w-4" /></button>
                        </Can>
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            )}
          </CardBody>
        </Card>
      )}

      {tab === "compensation" && (
        <Can code={PERMISSIONS.employeeCompensation.view} fallback={<p className="text-sm text-slate-500">You don't have access to compensation information.</p>}>
          <Card>
            <CardHeader title="Compensation History" description="A new profile supersedes the previous one -- history is never edited or deleted." action={<Can code={PERMISSIONS.employeeCompensation.create}><Button size="sm" onClick={() => setCompensationModalOpen(true)}><Plus className="h-4 w-4" /> New Profile</Button></Can>} />
            <CardBody>
              {!compensation?.results.length ? (
                <p className="py-6 text-center text-sm text-slate-500">No compensation profile on record.</p>
              ) : (
                <table className="w-full text-left text-sm">
                  <thead className="text-xs uppercase text-slate-400"><tr><th className="py-1.5">Base Salary</th><th className="py-1.5">Effective From</th><th className="py-1.5">Effective To</th><th className="py-1.5">Active</th></tr></thead>
                  <tbody className="divide-y divide-slate-100">
                    {compensation.results.map((c) => (
                      <tr key={c.id}>
                        <td className="py-1.5">{formatMoney(c.base_salary, c.currency)}</td>
                        <td className="py-1.5">{formatDate(c.effective_from)}</td>
                        <td className="py-1.5">{c.effective_to ? formatDate(c.effective_to) : "Current"}</td>
                        <td className="py-1.5"><Badge status={c.is_active ? "success" : "neutral"}>{c.is_active ? "Active" : "Superseded"}</Badge></td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              )}
            </CardBody>
          </Card>
        </Can>
      )}

      <ConfirmDialog
        open={suspendConfirm}
        title="Suspend this employee?"
        description="They can be reactivated later."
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

      {addressModalOpen && <AddAddressModal employeeId={employee.id} onClose={() => setAddressModalOpen(false)} onAdded={() => { invalidate(); setAddressModalOpen(false); }} />}
      {contactModalOpen && <AddContactModal employeeId={employee.id} onClose={() => setContactModalOpen(false)} onAdded={() => { invalidate(); setContactModalOpen(false); }} />}
      {documentModalOpen && <AddDocumentModal employeeId={employee.id} onClose={() => setDocumentModalOpen(false)} onAdded={() => { invalidate(); setDocumentModalOpen(false); }} />}
      {compensationModalOpen && (
        <AddCompensationModal
          employeeId={employee.id}
          onClose={() => setCompensationModalOpen(false)}
          onAdded={() => {
            void queryClient.invalidateQueries({ queryKey: ["employee-compensation", id] });
            setCompensationModalOpen(false);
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
  const titles = { terminate: "Terminate Employment", resign: "Record Resignation", retire: "Record Retirement" };

  const mutation = useMutation({
    mutationFn: () => {
      const input = { termination_date: date || undefined, termination_reason: reason };
      if (action === "terminate") return employeesApi.terminate(employeeId, { ...input, termination_reason: reason });
      if (action === "resign") return employeesApi.resign(employeeId, input);
      return employeesApi.retire(employeeId, input);
    },
    onSuccess: () => {
      onDone();
      push({ variant: "success", title: "Employment status updated" });
    },
    onError: (err) => push({ variant: "error", title: "Couldn't update employment status", description: friendlyErrorMessage(err) }),
  });

  return (
    <Modal
      open
      onClose={onClose}
      title={titles[action]}
      footer={<><Button variant="outline" onClick={onClose}>Cancel</Button><Button variant="danger" disabled={action === "terminate" && !reason} loading={mutation.isPending} onClick={() => mutation.mutate()}>Confirm</Button></>}
    >
      <div className="flex flex-col gap-4">
        <Input label="Date" type="date" value={date} onChange={(e) => setDate(e.target.value)} hint="Defaults to today" />
        <Textarea label="Reason" required={action === "terminate"} value={reason} onChange={(e) => setReason(e.target.value)} />
      </div>
    </Modal>
  );
}

function AddAddressModal({ employeeId, onClose, onAdded }: { employeeId: string; onClose: () => void; onAdded: () => void }) {
  const { push } = useToast();
  const [form, setForm] = useState<EmployeeAddressInput>({ address_type: "home", address_line_1: "", city: "", country: "", is_primary: false });
  const mutation = useMutation({
    mutationFn: () => employeesApi.addAddress(employeeId, form),
    onSuccess: () => { onAdded(); push({ variant: "success", title: "Address added" }); },
    onError: (err) => push({ variant: "error", title: "Couldn't add address", description: friendlyErrorMessage(err) }),
  });
  return (
    <Modal open onClose={onClose} title="Add Address" footer={<><Button variant="outline" onClick={onClose}>Cancel</Button><Button loading={mutation.isPending} onClick={() => mutation.mutate()}>Add</Button></>}>
      <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
        <Select label="Type" options={[{ value: "home", label: "Home" }, { value: "permanent", label: "Permanent" }, { value: "other", label: "Other" }]} value={form.address_type} onChange={(e) => setForm((f) => ({ ...f, address_type: e.target.value }))} />
        <div className="sm:col-span-2"><Input label="Address Line 1" value={form.address_line_1} onChange={(e) => setForm((f) => ({ ...f, address_line_1: e.target.value }))} /></div>
        <Input label="City" value={form.city} onChange={(e) => setForm((f) => ({ ...f, city: e.target.value }))} />
        <Input label="Country" placeholder="2-letter code" maxLength={2} value={form.country} onChange={(e) => setForm((f) => ({ ...f, country: e.target.value }))} />
      </div>
    </Modal>
  );
}

function AddContactModal({ employeeId, onClose, onAdded }: { employeeId: string; onClose: () => void; onAdded: () => void }) {
  const { push } = useToast();
  const [form, setForm] = useState<EmergencyContactInput>({ name: "", relationship: "", phone: "", is_primary: false });
  const mutation = useMutation({
    mutationFn: () => employeesApi.addEmergencyContact(employeeId, form),
    onSuccess: () => { onAdded(); push({ variant: "success", title: "Contact added" }); },
    onError: (err) => push({ variant: "error", title: "Couldn't add contact", description: friendlyErrorMessage(err) }),
  });
  return (
    <Modal open onClose={onClose} title="Add Emergency Contact" footer={<><Button variant="outline" onClick={onClose}>Cancel</Button><Button disabled={!form.name} loading={mutation.isPending} onClick={() => mutation.mutate()}>Add</Button></>}>
      <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
        <Input label="Name" required value={form.name} onChange={(e) => setForm((f) => ({ ...f, name: e.target.value }))} />
        <Input label="Relationship" value={form.relationship} onChange={(e) => setForm((f) => ({ ...f, relationship: e.target.value }))} />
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
    onSuccess: () => { onAdded(); push({ variant: "success", title: "Document added" }); },
    onError: (err) => push({ variant: "error", title: "Couldn't add document", description: friendlyErrorMessage(err) }),
  });
  return (
    <Modal open onClose={onClose} title="Add Document" footer={<><Button variant="outline" onClick={onClose}>Cancel</Button><Button disabled={!form.file_url} loading={mutation.isPending} onClick={() => mutation.mutate()}>Add</Button></>}>
      <div className="flex flex-col gap-4">
        <Select label="Type" options={[{ value: "id_proof", label: "ID Proof" }, { value: "contract", label: "Contract" }, { value: "certificate", label: "Certificate" }, { value: "other", label: "Other" }]} value={form.document_type} onChange={(e) => setForm((f) => ({ ...f, document_type: e.target.value }))} />
        <Input label="Title" value={form.title} onChange={(e) => setForm((f) => ({ ...f, title: e.target.value }))} />
        <Input label="File URL" required value={form.file_url} onChange={(e) => setForm((f) => ({ ...f, file_url: e.target.value }))} />
        <Input label="Expiry Date" type="date" value={form.expiry_date ?? ""} onChange={(e) => setForm((f) => ({ ...f, expiry_date: e.target.value || null }))} />
      </div>
    </Modal>
  );
}

function AddCompensationModal({ employeeId, onClose, onAdded }: { employeeId: string; onClose: () => void; onAdded: () => void }) {
  const { push } = useToast();
  const [form, setForm] = useState<EmployeeCompensationInput>({ base_salary: "", currency: "NPR", effective_from: "" });
  const mutation = useMutation({
    mutationFn: () => employeesApi.addCompensation(employeeId, form),
    onSuccess: () => { onAdded(); push({ variant: "success", title: "Compensation profile created" }); },
    onError: (err) => push({ variant: "error", title: "Couldn't create profile", description: friendlyErrorMessage(err) }),
  });
  return (
    <Modal open onClose={onClose} title="New Compensation Profile" footer={<><Button variant="outline" onClick={onClose}>Cancel</Button><Button disabled={!form.base_salary || !form.effective_from} loading={mutation.isPending} onClick={() => mutation.mutate()}>Create</Button></>}>
      <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
        <Input label="Base Salary" type="number" step="0.01" required value={form.base_salary} onChange={(e) => setForm((f) => ({ ...f, base_salary: e.target.value }))} />
        <Input label="Currency" maxLength={3} value={form.currency} onChange={(e) => setForm((f) => ({ ...f, currency: e.target.value }))} />
        <Input label="Effective From" type="date" required value={form.effective_from} onChange={(e) => setForm((f) => ({ ...f, effective_from: e.target.value }))} />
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
