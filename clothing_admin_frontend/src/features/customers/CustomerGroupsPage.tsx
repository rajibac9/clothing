import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { Plus, Users } from "lucide-react";
import { useState } from "react";

import { customerGroupsApi } from "@/api/services/customers";
import { PageHeader } from "@/components/layout/PageHeader";
import { AddByName } from "@/components/patterns/AddByName";
import { Panel } from "@/components/patterns/Panel";
import { Button } from "@/components/ui/Button";
import { StatusBadge } from "@/components/ui/StatusBadge";
import { Switch } from "@/components/ui/Switch";
import { useToast } from "@/components/ui/ToastProvider";
import { PERMISSIONS } from "@/constants/permissions";
import { Can } from "@/permissions/Can";
import { friendlyErrorMessage } from "@/utils/apiError";
import { shortCode } from "@/utils/shortCode";

export function CustomerGroupsPage() {
  const queryClient = useQueryClient();
  const { push } = useToast();
  const [adding, setAdding] = useState(false);
  const { data } = useQuery({ queryKey: ["customer-groups"], queryFn: () => customerGroupsApi.list({ page_size: 100 }) });
  const refresh = () => void queryClient.invalidateQueries({ queryKey: ["customer-groups"] });

  const toggle = useMutation({
    mutationFn: ({ id, active }: { id: string; active: boolean }) => customerGroupsApi.update(id, { is_active: !active }),
    onSuccess: refresh,
    onError: (err) => push({ variant: "error", title: "Couldn't change the group", description: friendlyErrorMessage(err) }),
  });

  const add = (
    <Can code={PERMISSIONS.customerGroup.create}>
      <Button size="sm" variant="outline" onClick={() => setAdding(true)}>
        <Plus className="h-4 w-4" /> Add group
      </Button>
    </Can>
  );

  return (
    <div className="flex max-w-4xl flex-col gap-5">
      <PageHeader title="Customer groups" description="Sort your customers, so you can find them together." breadcrumbs={[{ label: "Customers", to: "/app/customers" }, { label: "Groups" }]} />
      <Panel title="Groups" icon={Users} rows={data?.results} empty={{ title: "No groups yet", description: "Regulars, wholesale, family and friends." }} action={add}>
        <ul className="divide-y divide-slate-100">
          {data?.results.map((g) => (
            <li key={g.id} className="flex items-center gap-4 py-2 text-sm">
              <div className="min-w-0 flex-1">
                <p className="font-medium text-slate-900">{g.name}</p>
                {g.description && <p className="text-[13px] text-slate-500">{g.description}</p>}
              </div>
              <Can code={PERMISSIONS.customerGroup.update} fallback={<StatusBadge value={g.is_active ? "active" : "inactive"} />}>
                <Switch checked={g.is_active} onChange={() => toggle.mutate({ id: g.id, active: g.is_active })} label={`Use the group ${g.name}`} hideLabel />
              </Can>
            </li>
          ))}
        </ul>
      </Panel>
      {adding && (
        <AddByName
          title="Add a group"
          placeholder="Regulars"
          about="Who belongs in it"
          save={(name, description) => customerGroupsApi.create({ name, code: shortCode(name), description })}
          onClose={() => setAdding(false)}
          onAdded={() => {
            refresh();
            setAdding(false);
          }}
        />
      )}
    </div>
  );
}
