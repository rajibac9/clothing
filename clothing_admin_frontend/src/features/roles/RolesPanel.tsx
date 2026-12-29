import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { Plus } from "lucide-react";
import { useMemo, useState } from "react";

import { permissionsApi, rolesApi } from "@/api/services/roles";
import { Badge } from "@/components/ui/Badge";
import { Button } from "@/components/ui/Button";
import { Card, CardBody } from "@/components/ui/Card";
import { ConfirmDialog } from "@/components/ui/ConfirmDialog";
import { Input, Textarea } from "@/components/ui/Field";
import { Modal } from "@/components/ui/Modal";
import { TableSkeleton } from "@/components/ui/Skeleton";
import { useToast } from "@/components/ui/ToastProvider";
import { Can } from "@/permissions/Can";
import { PERMISSIONS } from "@/constants/permissions";
import { friendlyErrorMessage } from "@/utils/apiError";
import type { Role } from "@/types/roles";

export function RolesPanel() {
  const queryClient = useQueryClient();
  const { push } = useToast();
  const [editing, setEditing] = useState<Role | "new" | null>(null);
  const [deactivating, setDeactivating] = useState<Role | null>(null);

  const { data, isLoading } = useQuery({ queryKey: ["roles"], queryFn: () => rolesApi.list() });

  const deactivate = useMutation({
    mutationFn: (id: number) => rolesApi.deactivate(id),
    onSuccess: () => {
      void queryClient.invalidateQueries({ queryKey: ["roles"] });
      push({ variant: "success", title: "Role deactivated" });
      setDeactivating(null);
    },
    onError: (err) => push({ variant: "error", title: "Couldn't deactivate role", description: friendlyErrorMessage(err) }),
  });

  return (
    <Card>
      <CardBody className="flex flex-col gap-3">
        <div className="flex justify-end">
          <Can code={PERMISSIONS.role.create}>
            <Button size="sm" onClick={() => setEditing("new")}><Plus className="h-4 w-4" /> New Role</Button>
          </Can>
        </div>
        {isLoading || !data ? (
          <TableSkeleton cols={4} />
        ) : (
          <table className="w-full text-left text-sm">
            <thead className="text-xs text-slate-400"><tr><th className="py-1.5">Role</th><th className="py-1.5">Permissions</th><th className="py-1.5">Type</th><th className="py-1.5"><span className="sr-only">Actions</span></th></tr></thead>
            <tbody className="divide-y divide-slate-100">
              {data.results.map((r) => (
                <tr key={r.id}>
                  <td className="py-1.5 font-medium text-slate-900">{r.name} <span className="ml-1 text-xs text-slate-400">{r.code}</span></td>
                  <td className="py-1.5">{r.permission_codes.length}</td>
                  <td className="py-1.5">{r.is_system ? <Badge status="info">System</Badge> : <Badge status="neutral">Custom</Badge>}</td>
                  <td className="py-1.5 text-right">
                    {r.is_custom && (
                      <div className="flex justify-end gap-3 text-xs font-medium">
                        <Can code={PERMISSIONS.role.update}>
                          <button type="button" onClick={() => setEditing(r)} className="text-brand-600 hover:underline">Edit</button>
                        </Can>
                        <Can code={PERMISSIONS.role.delete}>
                          <button type="button" onClick={() => setDeactivating(r)} className="text-danger-600 hover:underline">Deactivate</button>
                        </Can>
                      </div>
                    )}
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        )}
      </CardBody>

      {editing && (
        <RoleFormModal
          role={editing === "new" ? null : editing}
          onClose={() => setEditing(null)}
          onSaved={() => {
            void queryClient.invalidateQueries({ queryKey: ["roles"] });
            setEditing(null);
          }}
        />
      )}

      <ConfirmDialog
        open={!!deactivating}
        title="Deactivate this role?"
        description="Members holding this role will lose the permissions it grants. This can be reversed by re-creating the role."
        confirmLabel="Deactivate Role"
        loading={deactivate.isPending}
        onCancel={() => setDeactivating(null)}
        onConfirm={() => deactivating && deactivate.mutate(deactivating.id)}
      />
    </Card>
  );
}

function RoleFormModal({ role, onClose, onSaved }: { role: Role | null; onClose: () => void; onSaved: () => void }) {
  const { push } = useToast();
  const { data: permissions, isLoading } = useQuery({ queryKey: ["permissions"], queryFn: () => permissionsApi.list() });
  const [name, setName] = useState(role?.name ?? "");
  const [description, setDescription] = useState(role?.description ?? "");
  const [selected, setSelected] = useState<Set<string>>(new Set(role?.permission_codes ?? []));

  const grouped = useMemo(() => {
    const map = new Map<string, typeof permissions>();
    for (const p of permissions ?? []) {
      if (!map.has(p.module)) map.set(p.module, []);
      map.get(p.module)!.push(p);
    }
    return map;
  }, [permissions]);

  const mutation = useMutation({
    mutationFn: () => {
      const payload = { name, description, permission_codes: Array.from(selected) };
      return role ? rolesApi.update(role.id, payload) : rolesApi.create(payload);
    },
    onSuccess: () => {
      onSaved();
      push({ variant: "success", title: role ? "Role updated" : "Role created" });
    },
    onError: (err) => push({ variant: "error", title: "Couldn't save role", description: friendlyErrorMessage(err) }),
  });

  const toggle = (code: string) => {
    setSelected((prev) => {
      const next = new Set(prev);
      if (next.has(code)) next.delete(code);
      else next.add(code);
      return next;
    });
  };

  return (
    <Modal
      open
      onClose={onClose}
      title={role ? "Edit Role" : "New Role"}
      size="lg"
      footer={<><Button variant="outline" onClick={onClose}>Cancel</Button><Button disabled={!name} loading={mutation.isPending} onClick={() => mutation.mutate()}>{role ? "Save Changes" : "Create Role"}</Button></>}
    >
      <div className="flex flex-col gap-4">
        <Input label="Name" required value={name} onChange={(e) => setName(e.target.value)} />
        <Textarea label="Description" value={description} onChange={(e) => setDescription(e.target.value)} />

        <div>
          <p className="mb-2 text-sm font-medium text-slate-700">Permissions ({selected.size} selected)</p>
          {isLoading ? (
            <TableSkeleton cols={1} rows={4} />
          ) : (
            <div className="flex max-h-80 flex-col gap-4 overflow-y-auto rounded-lg border border-slate-200 p-3">
              {Array.from(grouped.entries()).map(([module, perms]) => (
                <div key={module}>
                  <p className="mb-1 text-xs font-semibold text-slate-400">{module}</p>
                  <div className="grid grid-cols-2 gap-1 sm:grid-cols-3">
                    {perms?.map((p) => (
                      <label key={p.code} className="flex items-center gap-1.5 text-sm text-slate-700" title={p.description}>
                        <input type="checkbox" checked={selected.has(p.code)} onChange={() => toggle(p.code)} />
                        {p.resource}.{p.action}
                      </label>
                    ))}
                  </div>
                </div>
              ))}
            </div>
          )}
        </div>
      </div>
    </Modal>
  );
}
