import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { Users, X } from "lucide-react";

import { membershipsApi, rolesApi } from "@/api/services/roles";
import { Panel } from "@/components/patterns/Panel";
import { Select } from "@/components/ui/Field";
import { useToast } from "@/components/ui/ToastProvider";
import { useCan } from "@/permissions/useCan";
import { statusLabel } from "@/utils/statusVariant";
import { PERMISSIONS } from "@/constants/permissions";
import { useTenant } from "@/app/providers/TenantProvider";
import { StatusBadge } from "@/components/ui/StatusBadge";
import { friendlyErrorMessage } from "@/utils/apiError";
import { formatDate } from "@/utils/format";

/** Who works in the shop, and which roles each of them has. */
export function TeamPanel() {
  const { tenant } = useTenant();
  const queryClient = useQueryClient();
  const { push } = useToast();
  const { can } = useCan();

  const { data: members } = useQuery({ queryKey: ["tenant-members", tenant?.id], queryFn: () => membershipsApi.list(tenant!.id), enabled: !!tenant });
  const { data: roles } = useQuery({ queryKey: ["roles", "options"], queryFn: () => rolesApi.list() });

  const assign = useMutation({
    mutationFn: ({ membershipId, code }: { membershipId: number; code: string }) => membershipsApi.assignRole(tenant!.id, membershipId, code),
    onSuccess: () => {
      void queryClient.invalidateQueries({ queryKey: ["tenant-members"] });
      push({ variant: "success", title: "Role assigned" });
    },
    onError: (err) => push({ variant: "error", title: "Couldn't assign role", description: friendlyErrorMessage(err) }),
  });

  const remove = useMutation({
    mutationFn: ({ membershipId, code }: { membershipId: number; code: string }) => membershipsApi.removeRole(tenant!.id, membershipId, code),
    onSuccess: () => {
      void queryClient.invalidateQueries({ queryKey: ["tenant-members"] });
      push({ variant: "success", title: "Role removed" });
    },
    onError: (err) => push({ variant: "error", title: "Couldn't remove role", description: friendlyErrorMessage(err) }),
  });

  const canAssign = can(PERMISSIONS.assignment.manage);
  const roleName = (code: string) => roles?.results.find((r) => r.code === code)?.name ?? statusLabel(code.toLowerCase());

  return (
    <Panel title="Team" icon={Users} rows={members?.results} empty={{ title: "Nobody works here yet" }}>
      <ul className="-mx-4 -mb-4 divide-y divide-slate-100 border-t border-slate-100 sm:-mx-5 sm:-mb-5">
        {members?.results.map((m) => {
          const name = `${m.user.first_name} ${m.user.last_name}`.trim() || m.user.email;
          const left = (roles?.results ?? []).filter((r) => r.is_active && !m.rbac_roles.includes(r.code));
          return (
            <li key={m.id} className="flex flex-wrap items-center gap-x-6 gap-y-3 px-4 py-3.5 sm:px-5">
              <div className="min-w-48 flex-1">
                <p className="font-medium text-slate-900">
                  {name}
                  {m.role === "owner" && <span className="ml-2 text-[13px] font-normal text-slate-500">Owner</span>}
                </p>
                <p className="text-[13px] text-slate-500">
                  {m.user.email}, since {formatDate(m.joined_at)}
                </p>
              </div>
              {m.status !== "active" && <StatusBadge value={m.status} />}
              <div className="flex flex-wrap items-center gap-2">
                {m.rbac_roles.map((code) => (
                  <span key={code} className="inline-flex h-8 items-center gap-1 rounded-lg bg-slate-100 pr-1 pl-2.5 text-[13px] font-medium text-slate-700 last:pr-2.5">
                    {roleName(code)}
                    {canAssign && (
                      <button type="button" onClick={() => remove.mutate({ membershipId: m.id, code })} aria-label={`Take the role ${roleName(code)} from ${name}`} title="Take it away" className="flex h-6 w-6 items-center justify-center rounded text-slate-500 hover:text-danger-600">
                        <X className="h-3.5 w-3.5" />
                      </button>
                    )}
                  </span>
                ))}
                {canAssign && left.length > 0 && (
                  <Select
                    aria-label={`Give ${name} a role`}
                    className="w-36"
                    placeholder="Add a role"
                    options={left.map((r) => ({ value: r.code, label: r.name }))}
                    value=""
                    disabled={assign.isPending}
                    onChange={(e) => e.target.value && assign.mutate({ membershipId: m.id, code: e.target.value })}
                  />
                )}
              </div>
            </li>
          );
        })}
      </ul>
    </Panel>
  );
}
