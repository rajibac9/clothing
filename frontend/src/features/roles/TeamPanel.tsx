import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { X } from "lucide-react";
import { useState } from "react";

import { membershipsApi, rolesApi } from "@/api/services/roles";
import { Badge } from "@/components/ui/Badge";
import { Card, CardBody } from "@/components/ui/Card";
import { Select } from "@/components/ui/Field";
import { TableSkeleton } from "@/components/ui/Skeleton";
import { useToast } from "@/components/ui/ToastProvider";
import { Can } from "@/permissions/Can";
import { PERMISSIONS } from "@/constants/permissions";
import { useTenant } from "@/app/providers/TenantProvider";
import { friendlyErrorMessage } from "@/utils/apiError";
import { formatDate } from "@/utils/format";
import { statusVariant } from "@/utils/statusVariant";

/** Assigns/removes Phase 04 RBAC roles per member -- distinct from the
 * Phase 02 owner/member flag shown in the "Base Role" column, which
 * this page never edits (see apps.roles.models's own docstring on why
 * both fields exist). */
export function TeamPanel() {
  const { tenant } = useTenant();
  const queryClient = useQueryClient();
  const { push } = useToast();
  const [assigningId, setAssigningId] = useState<number | null>(null);

  const { data: members, isLoading } = useQuery({ queryKey: ["tenant-members", tenant?.id], queryFn: () => membershipsApi.list(tenant!.id), enabled: !!tenant });
  const { data: roles } = useQuery({ queryKey: ["roles", "options"], queryFn: () => rolesApi.list() });

  const assign = useMutation({
    mutationFn: ({ membershipId, code }: { membershipId: number; code: string }) => membershipsApi.assignRole(tenant!.id, membershipId, code),
    onSuccess: () => {
      void queryClient.invalidateQueries({ queryKey: ["tenant-members"] });
      push({ variant: "success", title: "Role assigned" });
      setAssigningId(null);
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

  const roleOptions = (roles?.results ?? []).map((r) => ({ value: r.code, label: r.name }));

  return (
    <Card>
      <CardBody>
        {isLoading ? (
          <TableSkeleton cols={4} />
        ) : !members?.results.length ? (
          <p className="py-6 text-center text-sm text-slate-500">No team members yet.</p>
        ) : (
          <table className="w-full text-left text-sm">
            <thead className="text-xs uppercase text-slate-400"><tr><th className="py-1.5">Member</th><th className="py-1.5">Base Role</th><th className="py-1.5">RBAC Roles</th><th className="py-1.5">Status</th></tr></thead>
            <tbody className="divide-y divide-slate-100">
              {members.results.map((m) => (
                <tr key={m.id}>
                  <td className="py-1.5">
                    <p className="font-medium text-slate-900">{m.user.first_name} {m.user.last_name}</p>
                    <p className="text-xs text-slate-400">{m.user.email}</p>
                  </td>
                  <td className="py-1.5 capitalize">{m.role}</td>
                  <td className="py-1.5">
                    <div className="flex flex-wrap items-center gap-1.5">
                      {m.rbac_roles.map((code) => (
                        <Badge key={code} status="neutral">
                          {code}
                          <Can code={PERMISSIONS.assignment.manage}>
                            <button type="button" onClick={() => remove.mutate({ membershipId: m.id, code })} aria-label={`Remove ${code}`}>
                              <X className="h-3 w-3" />
                            </button>
                          </Can>
                        </Badge>
                      ))}
                      <Can code={PERMISSIONS.assignment.manage}>
                        {assigningId === m.id ? (
                          <Select
                            className="h-7 w-40 text-xs"
                            placeholder="Assign role..."
                            options={roleOptions.filter((o) => !m.rbac_roles.includes(o.value))}
                            value=""
                            onChange={(e) => e.target.value && assign.mutate({ membershipId: m.id, code: e.target.value })}
                          />
                        ) : (
                          <button type="button" onClick={() => setAssigningId(m.id)} className="text-xs font-medium text-brand-600 hover:underline">+ Add</button>
                        )}
                      </Can>
                    </div>
                  </td>
                  <td className="py-1.5"><Badge status={statusVariant(m.status)}>{m.status}</Badge> <span className="ml-1 text-xs text-slate-400">since {formatDate(m.joined_at)}</span></td>
                </tr>
              ))}
            </tbody>
          </table>
        )}
      </CardBody>
    </Card>
  );
}
