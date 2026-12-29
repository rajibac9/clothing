import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { Plus } from "lucide-react";
import { useState } from "react";

import { branchesApi } from "@/api/services/org";
import { Badge } from "@/components/ui/Badge";
import { Button } from "@/components/ui/Button";
import { Card, CardBody } from "@/components/ui/Card";
import { Input } from "@/components/ui/Field";
import { Modal } from "@/components/ui/Modal";
import { TableSkeleton } from "@/components/ui/Skeleton";
import { PageHeader } from "@/components/layout/PageHeader";
import { useToast } from "@/components/ui/ToastProvider";
import { NoneYet } from "@/components/ui/NoneYet";
import { Can } from "@/permissions/Can";
import { PERMISSIONS } from "@/constants/permissions";
import { friendlyErrorMessage } from "@/utils/apiError";
import type { Branch, BranchInput } from "@/types/org";

export function BranchesPage() {
  const queryClient = useQueryClient();
  const { push } = useToast();
  const [editing, setEditing] = useState<Branch | "new" | null>(null);

  const { data, isLoading } = useQuery({ queryKey: ["branches"], queryFn: () => branchesApi.list({ page_size: 100 }) });

  const setDefault = useMutation({
    mutationFn: (id: string) => branchesApi.update(id, { is_default: true }),
    onSuccess: () => {
      void queryClient.invalidateQueries({ queryKey: ["branches"] });
      push({ variant: "success", title: "Default branch updated" });
    },
    onError: (err) => push({ variant: "error", title: "Couldn't set default", description: friendlyErrorMessage(err) }),
  });

  const deactivate = useMutation({
    mutationFn: (id: string) => branchesApi.remove(id),
    onSuccess: () => {
      void queryClient.invalidateQueries({ queryKey: ["branches"] });
      push({ variant: "success", title: "Branch deactivated" });
    },
    onError: (err) => push({ variant: "error", title: "Couldn't deactivate branch", description: friendlyErrorMessage(err) }),
  });

  return (
    <div className="flex flex-col gap-4">
      <PageHeader
        title="Branches"
        description="Physical locations your business operates from."
        action={<Can code={PERMISSIONS.branch.create}><Button onClick={() => setEditing("new")}><Plus className="h-4 w-4" /> New Branch</Button></Can>}
      />

      <Card>
        <CardBody>
          {isLoading ? (
            <TableSkeleton cols={5} />
          ) : !data?.results.length ? (
            <NoneYet>No branches yet.</NoneYet>
          ) : (
            <table className="w-full text-left text-sm">
              <thead className="text-xs text-slate-400"><tr><th className="py-1.5">Name</th><th className="py-1.5">City</th><th className="py-1.5">Status</th><th className="py-1.5" /></tr></thead>
              <tbody className="divide-y divide-slate-100">
                {data.results.map((b) => (
                  <tr key={b.id}>
                    <td className="py-1.5 font-medium text-slate-900">
                      {b.name} <span className="ml-1 text-xs text-slate-400">{b.code}</span>{" "}
                      {b.is_default && <Badge status="info">Default</Badge>}
                    </td>
                    <td className="py-1.5">{b.city || "-"}</td>
                    <td className="py-1.5"><Badge status={b.is_active ? "success" : "neutral"}>{b.is_active ? "Active" : "Inactive"}</Badge></td>
                    <td className="py-1.5 text-right">
                      <div className="flex justify-end gap-3 text-xs font-medium">
                        <Can code={PERMISSIONS.branch.update}>
                          <button type="button" onClick={() => setEditing(b)} className="text-brand-600 hover:underline">Edit</button>
                          {!b.is_default && <button type="button" onClick={() => setDefault.mutate(b.id)} className="text-brand-600 hover:underline">Make Default</button>}
                        </Can>
                        {b.is_active && !b.is_default && (
                          <Can code={PERMISSIONS.branch.delete}>
                            <button type="button" onClick={() => deactivate.mutate(b.id)} className="text-danger-600 hover:underline">Deactivate</button>
                          </Can>
                        )}
                      </div>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          )}
        </CardBody>
      </Card>

      {editing && <BranchFormModal branch={editing === "new" ? null : editing} onClose={() => setEditing(null)} onSaved={() => { void queryClient.invalidateQueries({ queryKey: ["branches"] }); setEditing(null); }} />}
    </div>
  );
}

function BranchFormModal({ branch, onClose, onSaved }: { branch: Branch | null; onClose: () => void; onSaved: () => void }) {
  const { push } = useToast();
  const [form, setForm] = useState<BranchInput & { name: string }>({
    name: branch?.name ?? "",
    phone: branch?.phone ?? "",
    email: branch?.email ?? "",
    address_line_1: branch?.address_line_1 ?? "",
    city: branch?.city ?? "",
    country: branch?.country ?? "",
  });

  const mutation = useMutation({
    mutationFn: () => (branch ? branchesApi.update(branch.id, form) : branchesApi.create(form)),
    onSuccess: () => {
      onSaved();
      push({ variant: "success", title: branch ? "Branch updated" : "Branch created" });
    },
    onError: (err) => push({ variant: "error", title: "Couldn't save branch", description: friendlyErrorMessage(err) }),
  });

  return (
    <Modal
      open
      onClose={onClose}
      title={branch ? "Edit Branch" : "New Branch"}
      footer={<><Button variant="outline" onClick={onClose}>Cancel</Button><Button disabled={!form.name} loading={mutation.isPending} onClick={() => mutation.mutate()}>{branch ? "Save Changes" : "Create"}</Button></>}
    >
      <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
        <Input label="Name" required value={form.name} onChange={(e) => setForm((f) => ({ ...f, name: e.target.value }))} />
        <Input label="Phone" value={form.phone} onChange={(e) => setForm((f) => ({ ...f, phone: e.target.value }))} />
        <Input label="Email" type="email" value={form.email} onChange={(e) => setForm((f) => ({ ...f, email: e.target.value }))} />
        <Input label="Country" placeholder="2-letter code" maxLength={2} value={form.country} onChange={(e) => setForm((f) => ({ ...f, country: e.target.value }))} />
        <div className="sm:col-span-2"><Input label="Address Line 1" value={form.address_line_1} onChange={(e) => setForm((f) => ({ ...f, address_line_1: e.target.value }))} /></div>
        <Input label="City" value={form.city} onChange={(e) => setForm((f) => ({ ...f, city: e.target.value }))} />
      </div>
    </Modal>
  );
}
