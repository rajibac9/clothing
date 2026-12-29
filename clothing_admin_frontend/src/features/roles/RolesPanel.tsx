import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { Lock, Plus, ShieldCheck } from "lucide-react";
import { useState } from "react";

import { permissionsApi, rolesApi } from "@/api/services/roles";
import { MoreMenu } from "@/components/ui/MoreMenu";
import { Button } from "@/components/ui/Button";
import { Panel } from "@/components/patterns/Panel";
import { ConfirmDialog } from "@/components/ui/ConfirmDialog";
import { Input } from "@/components/ui/Field";
import { Modal } from "@/components/ui/Modal";
import { TableSkeleton } from "@/components/ui/Skeleton";
import { useToast } from "@/components/ui/ToastProvider";
import { Can } from "@/permissions/Can";
import { useCan } from "@/permissions/useCan";
import { PermissionPicker } from "./PermissionPicker";
import { PERMISSIONS } from "@/constants/permissions";
import { friendlyErrorMessage } from "@/utils/apiError";
import type { Role } from "@/types/roles";

export function RolesPanel() {
  const queryClient = useQueryClient();
  const { push } = useToast();
  const { can } = useCan();
  const [editing, setEditing] = useState<Role | "new" | null>(null);
  const [deactivating, setDeactivating] = useState<Role | null>(null);

  const { data } = useQuery({ queryKey: ["roles"], queryFn: () => rolesApi.list() });

  const deactivate = useMutation({
    mutationFn: (id: number) => rolesApi.deactivate(id),
    onSuccess: () => {
      void queryClient.invalidateQueries({ queryKey: ["roles"] });
      push({ variant: "success", title: "The role is no longer used" });
      setDeactivating(null);
    },
    onError: (err) => push({ variant: "error", title: "Not changed", description: friendlyErrorMessage(err) }),
  });

  return (
    <>
      <Panel
        title="Roles"
        description="What somebody with this role can see and do."
        action={
          <Can code={PERMISSIONS.role.create}>
          <Button onClick={() => setEditing("new")}><Plus className="h-4 w-4" /> Add role</Button>
        </Can>
        }
        icon={ShieldCheck}
        rows={data?.results}
        empty={{ title: "No roles yet", description: "Give each person only what they need." }}
      >
        <ul className="-mx-4 -mb-4 divide-y divide-slate-100 border-t border-slate-100 sm:-mx-5 sm:-mb-5">
          {data?.results.map((r) => (
            <li key={r.id} className="flex items-center gap-4 px-4 py-3.5 sm:px-5">
              <div className="min-w-0 flex-1">
                <p className="font-medium text-slate-900">{r.name}</p>
                <p className="text-[13px] text-slate-500">{r.description || (r.is_system ? "Comes with the app" : "Made by you")}</p>
              </div>
              <p className="hidden text-[13px] whitespace-nowrap text-slate-500 sm:block">{r.permission_codes.length} rights</p>
              {r.is_custom ? (
                <MoreMenu
                  label={`More for ${r.name}`}
                  actions={[
                    can(PERMISSIONS.role.update) && { label: "Edit", onClick: () => setEditing(r) },
                    can(PERMISSIONS.role.delete) && { label: "Stop using it", danger: true, onClick: () => setDeactivating(r) },
                  ]}
                />
              ) : (
                <span className="flex h-10 w-10 items-center justify-center text-slate-400" title="Comes with the app, and stays as it is">
                  <Lock aria-label="Can't be changed" className="h-4 w-4" />
                </span>
              )}
            </li>
          ))}
        </ul>
      </Panel>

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
        title="Stop using this role?"
        description="Everybody who has it loses these rights at once."
        confirmLabel="Stop using it"
        loading={deactivate.isPending}
        onCancel={() => setDeactivating(null)}
        onConfirm={() => deactivating && deactivate.mutate(deactivating.id)}
      />
    </>
  );
}

function RoleFormModal({ role, onClose, onSaved }: { role: Role | null; onClose: () => void; onSaved: () => void }) {
  const { push } = useToast();
  const { data: permissions } = useQuery({ queryKey: ["permissions"], queryFn: () => permissionsApi.list() });
  const [name, setName] = useState(role?.name ?? "");
  const [description, setDescription] = useState(role?.description ?? "");
  const [selected, setSelected] = useState<Set<string>>(new Set(role?.permission_codes ?? []));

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

  return (
    <Modal
      open
      onClose={onClose}
      title={role ? "Edit role" : "New role"}
      size="lg"
      footer={<><Button variant="outline" onClick={onClose}>Cancel</Button><Button disabled={!name} loading={mutation.isPending} onClick={() => mutation.mutate()}>{role ? "Save" : "Create role"}</Button></>}
    >
      <div className="flex flex-col gap-4">
        <Input label="Name" placeholder="Weekend cashier" required value={name} onChange={(e) => setName(e.target.value)} />
        <Input label="In a few words" value={description} onChange={(e) => setDescription(e.target.value)} />

        <div>
          <p className="mb-2 text-[13px] font-medium text-slate-700">What they can do</p>
          {permissions ? <PermissionPicker permissions={permissions} selected={selected} onChange={setSelected} /> : <TableSkeleton cols={1} rows={4} />}
        </div>
      </div>
    </Modal>
  );
}
