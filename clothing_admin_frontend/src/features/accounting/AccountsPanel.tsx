import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { Plus } from "lucide-react";
import { useState } from "react";

import { accountsApi } from "@/api/services/accounting";
import { Badge } from "@/components/ui/Badge";
import { Button } from "@/components/ui/Button";
import { Card, CardBody } from "@/components/ui/Card";
import { Input, Select } from "@/components/ui/Field";
import { Modal } from "@/components/ui/Modal";
import { TableSkeleton } from "@/components/ui/Skeleton";
import { useToast } from "@/components/ui/ToastProvider";
import { NoneYet } from "@/components/ui/NoneYet";
import { Can } from "@/permissions/Can";
import { PERMISSIONS } from "@/constants/permissions";
import { friendlyErrorMessage } from "@/utils/apiError";

const ACCOUNT_TYPE_OPTIONS = [
  { value: "asset", label: "Asset" },
  { value: "liability", label: "Liability" },
  { value: "equity", label: "Equity" },
  { value: "revenue", label: "Revenue" },
  { value: "expense", label: "Expense" },
];

export function AccountsPanel() {
  const queryClient = useQueryClient();
  const { push } = useToast();
  const [modalOpen, setModalOpen] = useState(false);
  const [code, setCode] = useState("");
  const [name, setName] = useState("");
  const [type, setType] = useState("asset");
  const [parentId, setParentId] = useState("");

  const { data, isLoading } = useQuery({ queryKey: ["accounting-accounts"], queryFn: () => accountsApi.list({ page_size: 200, ordering: "code" }) });

  const create = useMutation({
    mutationFn: () => accountsApi.create({ code, name, account_type: type, parent_id: parentId || undefined }),
    onSuccess: () => {
      void queryClient.invalidateQueries({ queryKey: ["accounting-accounts"] });
      push({ variant: "success", title: "Account created" });
      setModalOpen(false);
      setCode("");
      setName("");
    },
    onError: (err) => push({ variant: "error", title: "Couldn't create account", description: friendlyErrorMessage(err) }),
  });

  const parentOptions = (data?.results ?? []).map((a) => ({ value: a.id, label: `${a.code} — ${a.name}` }));

  return (
    <Card>
      <CardBody className="flex flex-col gap-3">
        <div className="flex justify-end">
          <Can code={PERMISSIONS.accountingAccount.view}>
            <Button size="sm" onClick={() => setModalOpen(true)}><Plus className="h-4 w-4" /> New Account</Button>
          </Can>
        </div>
        {isLoading ? (
          <TableSkeleton cols={5} />
        ) : !data?.results.length ? (
          <NoneYet>No accounts yet.</NoneYet>
        ) : (
          <table className="w-full text-left text-sm">
            <thead className="text-xs text-slate-400">
              <tr><th className="py-1.5">Code</th><th className="py-1.5">Name</th><th className="py-1.5">Type</th><th className="py-1.5">Parent</th><th className="py-1.5">Status</th></tr>
            </thead>
            <tbody className="divide-y divide-slate-100">
              {data.results.map((a) => (
                <tr key={a.id}>
                  <td className="py-1.5 font-mono text-xs text-slate-500">{a.code}</td>
                  <td className="py-1.5 font-medium text-slate-900">{a.name} {a.is_system && <Badge status="info">System</Badge>}</td>
                  <td className="py-1.5 capitalize">{a.account_type}</td>
                  <td className="py-1.5">{a.parent_name ?? "-"}</td>
                  <td className="py-1.5"><Badge status={a.is_active ? "success" : "neutral"}>{a.is_active ? "Active" : "Inactive"}</Badge></td>
                </tr>
              ))}
            </tbody>
          </table>
        )}
      </CardBody>

      <Modal
        open={modalOpen}
        onClose={() => setModalOpen(false)}
        title="New Account"
        footer={<><Button variant="outline" onClick={() => setModalOpen(false)}>Cancel</Button><Button disabled={!code || !name} loading={create.isPending} onClick={() => create.mutate()}>Create</Button></>}
      >
        <div className="flex flex-col gap-4">
          <Input label="Code" required value={code} onChange={(e) => setCode(e.target.value)} />
          <Input label="Name" required value={name} onChange={(e) => setName(e.target.value)} />
          <Select label="Type" options={ACCOUNT_TYPE_OPTIONS} value={type} onChange={(e) => setType(e.target.value)} />
          <Select label="Parent Account" placeholder="No parent" options={parentOptions} value={parentId} onChange={(e) => setParentId(e.target.value)} />
        </div>
      </Modal>
    </Card>
  );
}
