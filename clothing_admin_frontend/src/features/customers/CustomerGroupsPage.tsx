import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { Plus } from "lucide-react";
import { useState } from "react";

import { customerGroupsApi } from "@/api/services/customers";
import { Badge } from "@/components/ui/Badge";
import { Button } from "@/components/ui/Button";
import { Card, CardBody } from "@/components/ui/Card";
import { Input, Textarea } from "@/components/ui/Field";
import { Modal } from "@/components/ui/Modal";
import { TableSkeleton } from "@/components/ui/Skeleton";
import { PageHeader } from "@/components/layout/PageHeader";
import { useToast } from "@/components/ui/ToastProvider";
import { NoneYet } from "@/components/ui/NoneYet";
import { Can } from "@/permissions/Can";
import { PERMISSIONS } from "@/constants/permissions";
import { friendlyErrorMessage } from "@/utils/apiError";

export function CustomerGroupsPage() {
  const queryClient = useQueryClient();
  const { push } = useToast();
  const [modalOpen, setModalOpen] = useState(false);
  const [name, setName] = useState("");
  const [code, setCode] = useState("");
  const [description, setDescription] = useState("");

  const { data, isLoading } = useQuery({ queryKey: ["customer-groups"], queryFn: () => customerGroupsApi.list({ page_size: 100 }) });

  const create = useMutation({
    mutationFn: () => customerGroupsApi.create({ name, code, description }),
    onSuccess: () => {
      void queryClient.invalidateQueries({ queryKey: ["customer-groups"] });
      push({ variant: "success", title: "Group created" });
      setModalOpen(false);
      setName("");
      setCode("");
      setDescription("");
    },
    onError: (err) => push({ variant: "error", title: "Couldn't create group", description: friendlyErrorMessage(err) }),
  });

  const toggle = useMutation({
    mutationFn: ({ id, active }: { id: string; active: boolean }) => customerGroupsApi.update(id, { is_active: !active }),
    onSuccess: () => {
      void queryClient.invalidateQueries({ queryKey: ["customer-groups"] });
      push({ variant: "success", title: "Group updated" });
    },
    onError: (err) => push({ variant: "error", title: "Couldn't update group", description: friendlyErrorMessage(err) }),
  });

  return (
    <div className="flex flex-col gap-4">
      <PageHeader
        title="Customer Groups"
        breadcrumbs={[{ label: "Customers", to: "/app/customers" }, { label: "Groups" }]}
        action={
          <Can code={PERMISSIONS.customerGroup.create}>
            <Button onClick={() => setModalOpen(true)}><Plus className="h-4 w-4" /> New Group</Button>
          </Can>
        }
      />

      <Card>
        <CardBody>
          {isLoading ? (
            <TableSkeleton cols={3} />
          ) : !data?.results.length ? (
            <NoneYet>No customer groups yet.</NoneYet>
          ) : (
            <table className="w-full text-left text-sm">
              <thead className="text-xs text-slate-400">
                <tr>
                  <th className="py-1.5">Name</th>
                  <th className="py-1.5">Description</th>
                  <th className="py-1.5">Status</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100">
                {data.results.map((g) => (
                  <tr key={g.id}>
                    <td className="py-1.5 font-medium text-slate-900">{g.name} <span className="ml-1 text-xs text-slate-400">{g.code}</span></td>
                    <td className="py-1.5">{g.description || "-"}</td>
                    <td className="py-1.5">
                      <Can code={PERMISSIONS.customerGroup.update} fallback={<Badge status={g.is_active ? "success" : "neutral"}>{g.is_active ? "Active" : "Inactive"}</Badge>}>
                        <button type="button" onClick={() => toggle.mutate({ id: g.id, active: g.is_active })} className="text-xs font-medium text-brand-600 hover:underline">
                          {g.is_active ? "Deactivate" : "Activate"}
                        </button>
                      </Can>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          )}
        </CardBody>
      </Card>

      <Modal
        open={modalOpen}
        onClose={() => setModalOpen(false)}
        title="New Customer Group"
        footer={<><Button variant="outline" onClick={() => setModalOpen(false)}>Cancel</Button><Button disabled={!name || !code} loading={create.isPending} onClick={() => create.mutate()}>Create</Button></>}
      >
        <div className="flex flex-col gap-4">
          <Input label="Name" required value={name} onChange={(e) => setName(e.target.value)} />
          <Input label="Code" required value={code} onChange={(e) => setCode(e.target.value)} />
          <Textarea label="Description" value={description} onChange={(e) => setDescription(e.target.value)} />
        </div>
      </Modal>
    </div>
  );
}
