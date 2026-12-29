import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { Plus } from "lucide-react";
import { useState } from "react";

import { branchesApi, warehousesApi } from "@/api/services/org";
import { Badge } from "@/components/ui/Badge";
import { Button } from "@/components/ui/Button";
import { Card, CardBody } from "@/components/ui/Card";
import { Input, Select } from "@/components/ui/Field";
import { Modal } from "@/components/ui/Modal";
import { TableSkeleton } from "@/components/ui/Skeleton";
import { PageHeader } from "@/components/layout/PageHeader";
import { useToast } from "@/components/ui/ToastProvider";
import { NoneYet } from "@/components/ui/NoneYet";
import { Can } from "@/permissions/Can";
import { PERMISSIONS } from "@/constants/permissions";
import { friendlyErrorMessage } from "@/utils/apiError";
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
  const [editing, setEditing] = useState<Warehouse | "new" | null>(null);

  const { data, isLoading } = useQuery({ queryKey: ["warehouses"], queryFn: () => warehousesApi.list({ page_size: 100 }) });

  const setDefault = useMutation({
    mutationFn: (id: string) => warehousesApi.update(id, { is_default: true }),
    onSuccess: () => {
      void queryClient.invalidateQueries({ queryKey: ["warehouses"] });
      push({ variant: "success", title: "Default warehouse updated" });
    },
    onError: (err) => push({ variant: "error", title: "Couldn't set default", description: friendlyErrorMessage(err) }),
  });

  const deactivate = useMutation({
    mutationFn: (id: string) => warehousesApi.remove(id),
    onSuccess: () => {
      void queryClient.invalidateQueries({ queryKey: ["warehouses"] });
      push({ variant: "success", title: "Warehouse deactivated" });
    },
    onError: (err) => push({ variant: "error", title: "Couldn't deactivate warehouse", description: friendlyErrorMessage(err) }),
  });

  return (
    <div className="flex flex-col gap-4">
      <PageHeader
        title="Warehouses"
        description="Every stock-holding location in your business."
        action={<Can code={PERMISSIONS.warehouse.create}><Button onClick={() => setEditing("new")}><Plus className="h-4 w-4" /> New Warehouse</Button></Can>}
      />

      <Card>
        <CardBody>
          {isLoading ? (
            <TableSkeleton cols={5} />
          ) : !data?.results.length ? (
            <NoneYet>No warehouses yet.</NoneYet>
          ) : (
            <table className="w-full text-left text-sm">
              <thead className="text-xs text-slate-400"><tr><th className="py-1.5">Name</th><th className="py-1.5">Type</th><th className="py-1.5">City</th><th className="py-1.5">Status</th><th className="py-1.5"><span className="sr-only">Actions</span></th></tr></thead>
              <tbody className="divide-y divide-slate-100">
                {data.results.map((w) => (
                  <tr key={w.id}>
                    <td className="py-1.5 font-medium text-slate-900">
                      {w.name} <span className="ml-1 text-xs text-slate-400">{w.code}</span>{" "}
                      {w.is_default && <Badge status="info">Default</Badge>}
                    </td>
                    <td className="py-1.5 capitalize">{w.warehouse_type}</td>
                    <td className="py-1.5">{w.city || "-"}</td>
                    <td className="py-1.5"><Badge status={w.is_active ? "success" : "neutral"}>{w.is_active ? "Active" : "Inactive"}</Badge></td>
                    <td className="py-1.5 text-right">
                      <div className="flex justify-end gap-3 text-xs font-medium">
                        <Can code={PERMISSIONS.warehouse.update}>
                          <button type="button" onClick={() => setEditing(w)} className="text-brand-600 hover:underline">Edit</button>
                          {!w.is_default && <button type="button" onClick={() => setDefault.mutate(w.id)} className="text-brand-600 hover:underline">Make Default</button>}
                        </Can>
                        {w.is_active && !w.is_default && (
                          <Can code={PERMISSIONS.warehouse.delete}>
                            <button type="button" onClick={() => deactivate.mutate(w.id)} className="text-danger-600 hover:underline">Deactivate</button>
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
    country: warehouse?.country ?? "",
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
      title={warehouse ? "Edit Warehouse" : "New Warehouse"}
      footer={<><Button variant="outline" onClick={onClose}>Cancel</Button><Button disabled={!form.name} loading={mutation.isPending} onClick={() => mutation.mutate()}>{warehouse ? "Save Changes" : "Create"}</Button></>}
    >
      <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
        <Input label="Name" required value={form.name} onChange={(e) => setForm((f) => ({ ...f, name: e.target.value }))} />
        <Select label="Type" options={WAREHOUSE_TYPE_OPTIONS} value={form.warehouse_type} onChange={(e) => setForm((f) => ({ ...f, warehouse_type: e.target.value }))} />
        <Select label="Branch" placeholder="Central (no branch)" options={branchOptions} value={form.branch_id ?? ""} onChange={(e) => setForm((f) => ({ ...f, branch_id: e.target.value }))} />
        <Input label="City" value={form.city} onChange={(e) => setForm((f) => ({ ...f, city: e.target.value }))} />
        <Input label="Country" placeholder="2-letter code" maxLength={2} value={form.country} onChange={(e) => setForm((f) => ({ ...f, country: e.target.value }))} />
      </div>
    </Modal>
  );
}
