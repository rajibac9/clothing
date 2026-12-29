import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { Plus, Warehouse as WarehouseIcon } from "lucide-react";
import { useState } from "react";

import { branchesApi, warehousesApi } from "@/api/services/org";
import { Button } from "@/components/ui/Button";
import { PlacesTable } from "@/components/patterns/PlacesTable";
import { CountrySelect } from "@/components/ui/CountrySelect";
import { Input, Select } from "@/components/ui/Field";
import { Modal } from "@/components/ui/Modal";
import { PageHeader } from "@/components/layout/PageHeader";
import { useToast } from "@/components/ui/ToastProvider";
import { Can } from "@/permissions/Can";
import { useCan } from "@/permissions/useCan";
import { PERMISSIONS } from "@/constants/permissions";
import { friendlyErrorMessage } from "@/utils/apiError";
import { statusLabel } from "@/utils/statusVariant";
import type { Warehouse, WarehouseInput } from "@/types/org";

const WAREHOUSE_TYPE_OPTIONS = [
  { value: "central", label: "Central" },
  { value: "branch", label: "Branch" },
  { value: "distribution", label: "Distribution" },
  { value: "storage", label: "Storage" },
  { value: "transit", label: "Transit" },
  { value: "other", label: "Other" },
];

export function WarehousesListPage() {
  const queryClient = useQueryClient();
  const { push } = useToast();
  const { can } = useCan();
  const [editing, setEditing] = useState<Warehouse | "new" | null>(null);

  const { data } = useQuery({ queryKey: ["warehouses"], queryFn: () => warehousesApi.list({ page_size: 100 }) });

  const setDefault = useMutation({
    mutationFn: (id: string) => warehousesApi.update(id, { is_default: true }),
    onSuccess: () => {
      void queryClient.invalidateQueries({ queryKey: ["warehouses"] });
      push({ variant: "success", title: "This one comes first now" });
    },
    onError: (err) => push({ variant: "error", title: "Not changed", description: friendlyErrorMessage(err) }),
  });

  const deactivate = useMutation({
    mutationFn: (id: string) => warehousesApi.remove(id),
    onSuccess: () => {
      void queryClient.invalidateQueries({ queryKey: ["warehouses"] });
      push({ variant: "success", title: "This warehouse is no longer used" });
    },
    onError: (err) => push({ variant: "error", title: "Not changed", description: friendlyErrorMessage(err) }),
  });

  return (
    <div className="flex flex-col gap-4">
      <PageHeader
        title="Warehouses"
        description="Where your stock lies. The website sells from one of them."
        action={<Can code={PERMISSIONS.warehouse.create}><Button onClick={() => setEditing("new")}><Plus className="h-4 w-4" /> New warehouse</Button></Can>}
      />

      <PlacesTable
        places={data?.results}
        icon={WarehouseIcon}
        empty={{ title: "No warehouses yet", description: "Stock always lies in a warehouse, even when that is the back room of the shop." }} note={(w) => statusLabel(w.warehouse_type)}
        canChange={can(PERMISSIONS.warehouse.update)}
        canStop={can(PERMISSIONS.warehouse.delete)}
        onEdit={setEditing}
        onFirst={(w) => setDefault.mutate(w.id)}
        onStop={(w) => deactivate.mutate(w.id)}
      />

      {editing && <WarehouseFormModal warehouse={editing === "new" ? null : editing} onClose={() => setEditing(null)} onSaved={() => { void queryClient.invalidateQueries({ queryKey: ["warehouses"] }); setEditing(null); }} />}
    </div>
  );
}

function WarehouseFormModal({ warehouse, onClose, onSaved }: { warehouse: Warehouse | null; onClose: () => void; onSaved: () => void }) {
  const { push } = useToast();
  const { data: branches } = useQuery({ queryKey: ["branches", "options"], queryFn: () => branchesApi.list({ page_size: 100 }) });
  const [form, setForm] = useState<WarehouseInput & { name: string }>({
    name: warehouse?.name ?? "",
    branch_id: warehouse?.branch_id ?? "",
    warehouse_type: warehouse?.warehouse_type ?? "central",
    city: warehouse?.city ?? "",
    country: warehouse?.country ?? "NP",
  });

  const mutation = useMutation({
    mutationFn: () => {
      const payload = { ...form, branch_id: form.branch_id || null };
      return warehouse ? warehousesApi.update(warehouse.id, payload) : warehousesApi.create(payload);
    },
    onSuccess: () => {
      onSaved();
      push({ variant: "success", title: warehouse ? "Warehouse updated" : "Warehouse created" });
    },
    onError: (err) => push({ variant: "error", title: "Couldn't save warehouse", description: friendlyErrorMessage(err) }),
  });

  const branchOptions = (branches?.results ?? []).map((b) => ({ value: b.id, label: b.name }));

  return (
    <Modal
      open
      onClose={onClose}
      title={warehouse ? "Edit warehouse" : "New warehouse"}
      footer={<><Button variant="outline" onClick={onClose}>Cancel</Button><Button disabled={!form.name} loading={mutation.isPending} onClick={() => mutation.mutate()}>{warehouse ? "Save" : "Create"}</Button></>}
    >
      <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
        <Input label="Name" required value={form.name} onChange={(e) => setForm((f) => ({ ...f, name: e.target.value }))} />
        <Select label="Type" options={WAREHOUSE_TYPE_OPTIONS} value={form.warehouse_type} onChange={(e) => setForm((f) => ({ ...f, warehouse_type: e.target.value }))} />
        <Select label="Branch" placeholder="Central (no branch)" options={branchOptions} value={form.branch_id ?? ""} onChange={(e) => setForm((f) => ({ ...f, branch_id: e.target.value }))} />
        <Input label="City" value={form.city} onChange={(e) => setForm((f) => ({ ...f, city: e.target.value }))} />
        <CountrySelect value={form.country} onChange={(country) => setForm((f) => ({ ...f, country }))} />
      </div>
    </Modal>
  );
}
