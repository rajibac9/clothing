import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { Plus, Store as StoreIcon } from "lucide-react";
import { useState } from "react";

import { branchesApi } from "@/api/services/org";
import { Button } from "@/components/ui/Button";
import { PlacesTable } from "@/components/patterns/PlacesTable";
import { CountrySelect } from "@/components/ui/CountrySelect";
import { Input } from "@/components/ui/Field";
import { Modal } from "@/components/ui/Modal";
import { PageHeader } from "@/components/layout/PageHeader";
import { useToast } from "@/components/ui/ToastProvider";
import { Can } from "@/permissions/Can";
import { useCan } from "@/permissions/useCan";
import { PERMISSIONS } from "@/constants/permissions";
import { friendlyErrorMessage } from "@/utils/apiError";
import type { Branch, BranchInput } from "@/types/org";

export function BranchesPage() {
  const queryClient = useQueryClient();
  const { push } = useToast();
  const { can } = useCan();
  const [editing, setEditing] = useState<Branch | "new" | null>(null);

  const { data } = useQuery({ queryKey: ["branches"], queryFn: () => branchesApi.list({ page_size: 100 }) });

  const setDefault = useMutation({
    mutationFn: (id: string) => branchesApi.update(id, { is_default: true }),
    onSuccess: () => {
      void queryClient.invalidateQueries({ queryKey: ["branches"] });
      push({ variant: "success", title: "This one comes first now" });
    },
    onError: (err) => push({ variant: "error", title: "Not changed", description: friendlyErrorMessage(err) }),
  });

  const deactivate = useMutation({
    mutationFn: (id: string) => branchesApi.remove(id),
    onSuccess: () => {
      void queryClient.invalidateQueries({ queryKey: ["branches"] });
      push({ variant: "success", title: "This branch is no longer used" });
    },
    onError: (err) => push({ variant: "error", title: "Not changed", description: friendlyErrorMessage(err) }),
  });

  return (
    <div className="flex flex-col gap-4">
      <PageHeader
        title="Branches"
        description="Your shops and offices."
        action={<Can code={PERMISSIONS.branch.create}><Button onClick={() => setEditing("new")}><Plus className="h-4 w-4" /> New branch</Button></Can>}
      />

      <PlacesTable
        places={data?.results}
        icon={StoreIcon}
        empty={{ title: "No branches yet", description: "A branch is a shop or an office of yours." }}
        canChange={can(PERMISSIONS.branch.update)}
        canStop={can(PERMISSIONS.branch.delete)}
        onEdit={setEditing}
        onFirst={(b) => setDefault.mutate(b.id)}
        onStop={(b) => deactivate.mutate(b.id)}
      />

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
    country: branch?.country ?? "NP",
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
      title={branch ? "Edit branch" : "New branch"}
      footer={<><Button variant="outline" onClick={onClose}>Cancel</Button><Button disabled={!form.name} loading={mutation.isPending} onClick={() => mutation.mutate()}>{branch ? "Save" : "Create"}</Button></>}
    >
      <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
        <Input label="Name" required value={form.name} onChange={(e) => setForm((f) => ({ ...f, name: e.target.value }))} />
        <Input label="Phone" value={form.phone} onChange={(e) => setForm((f) => ({ ...f, phone: e.target.value }))} />
        <Input label="Email" type="email" value={form.email} onChange={(e) => setForm((f) => ({ ...f, email: e.target.value }))} />
        <CountrySelect value={form.country} onChange={(country) => setForm((f) => ({ ...f, country }))} />
        <div className="sm:col-span-2"><Input label="Street" value={form.address_line_1} onChange={(e) => setForm((f) => ({ ...f, address_line_1: e.target.value }))} /></div>
        <Input label="City" value={form.city} onChange={(e) => setForm((f) => ({ ...f, city: e.target.value }))} />
      </div>
    </Modal>
  );
}
