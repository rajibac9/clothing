import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { Plus } from "lucide-react";
import { useState } from "react";

import { paymentMethodsApi } from "@/api/services/payments";
import { Badge } from "@/components/ui/Badge";
import { Button } from "@/components/ui/Button";
import { Card, CardBody } from "@/components/ui/Card";
import { Input, Select } from "@/components/ui/Field";
import { Modal } from "@/components/ui/Modal";
import { Switch } from "@/components/ui/Switch";
import { TableSkeleton } from "@/components/ui/Skeleton";
import { useToast } from "@/components/ui/ToastProvider";
import { Can } from "@/permissions/Can";
import { PERMISSIONS } from "@/constants/permissions";
import { friendlyErrorMessage } from "@/utils/apiError";

const METHOD_TYPE_OPTIONS = [
  { value: "cash", label: "Cash" },
  { value: "card", label: "Card" },
  { value: "bank_transfer", label: "Bank Transfer" },
  { value: "mobile_wallet", label: "Mobile Wallet" },
  { value: "other", label: "Other" },
];

export function PaymentMethodsPanel() {
  const queryClient = useQueryClient();
  const { push } = useToast();
  const [modalOpen, setModalOpen] = useState(false);
  const [name, setName] = useState("");
  const [code, setCode] = useState("");
  const [methodType, setMethodType] = useState("cash");

  const { data, isLoading } = useQuery({ queryKey: ["payment-methods"], queryFn: () => paymentMethodsApi.list({ page_size: 100 }) });

  const invalidate = () => void queryClient.invalidateQueries({ queryKey: ["payment-methods"] });

  const create = useMutation({
    mutationFn: () => paymentMethodsApi.create({ name, code, method_type: methodType }),
    onSuccess: () => {
      invalidate();
      push({ variant: "success", title: "Payment method created" });
      setModalOpen(false);
      setName("");
      setCode("");
    },
    onError: (err) => push({ variant: "error", title: "Couldn't create method", description: friendlyErrorMessage(err) }),
  });

  const toggle = useMutation({
    mutationFn: ({ id, active }: { id: string; active: boolean }) => (active ? paymentMethodsApi.deactivate(id) : paymentMethodsApi.activate(id)),
    onSuccess: () => {
      invalidate();
      push({ variant: "success", title: "Payment method updated" });
    },
    onError: (err) => push({ variant: "error", title: "Couldn't update method", description: friendlyErrorMessage(err) }),
  });

  return (
    <Card>
      <CardBody className="flex flex-col gap-3">
        <div className="flex justify-end">
          <Can code={PERMISSIONS.paymentMethodAdmin.create}>
            <Button size="sm" onClick={() => setModalOpen(true)}>
              <Plus className="h-4 w-4" /> Add Method
            </Button>
          </Can>
        </div>

        {isLoading ? (
          <TableSkeleton cols={4} />
        ) : (
          <table className="w-full text-left text-sm">
            <thead className="text-xs uppercase text-slate-400">
              <tr>
                <th className="py-1.5">Name</th>
                <th className="py-1.5">Type</th>
                <th className="py-1.5">Source</th>
                <th className="py-1.5">Active</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-100">
              {data?.results.map((m) => (
                <tr key={m.id}>
                  <td className="py-1.5 font-medium text-slate-900">{m.name}</td>
                  <td className="py-1.5 capitalize">{m.method_type.replace(/_/g, " ")}</td>
                  <td className="py-1.5">{m.is_system ? <Badge status="info">System</Badge> : <Badge status="neutral">Custom</Badge>}</td>
                  <td className="py-1.5">
                    <Can code={PERMISSIONS.paymentMethodAdmin.update} fallback={<Badge status={m.is_active ? "success" : "neutral"}>{m.is_active ? "Active" : "Inactive"}</Badge>}>
                      <Switch checked={m.is_active} onChange={() => toggle.mutate({ id: m.id, active: m.is_active })} label="" />
                    </Can>
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        )}
      </CardBody>

      <Modal
        open={modalOpen}
        onClose={() => setModalOpen(false)}
        title="Add Payment Method"
        footer={
          <>
            <Button variant="outline" onClick={() => setModalOpen(false)}>Cancel</Button>
            <Button disabled={!name || !code} loading={create.isPending} onClick={() => create.mutate()}>Create</Button>
          </>
        }
      >
        <div className="flex flex-col gap-4">
          <Input label="Name" required value={name} onChange={(e) => setName(e.target.value)} />
          <Input label="Code" required hint="A short, unique identifier" value={code} onChange={(e) => setCode(e.target.value)} />
          <Select label="Type" options={METHOD_TYPE_OPTIONS} value={methodType} onChange={(e) => setMethodType(e.target.value)} />
        </div>
      </Modal>
    </Card>
  );
}
