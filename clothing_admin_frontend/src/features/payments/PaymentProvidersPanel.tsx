import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { Plus } from "lucide-react";
import { useState } from "react";

import { paymentProvidersApi } from "@/api/services/payments";
import { Badge } from "@/components/ui/Badge";
import { Button } from "@/components/ui/Button";
import { Card, CardBody } from "@/components/ui/Card";
import { Input } from "@/components/ui/Field";
import { Modal } from "@/components/ui/Modal";
import { TableSkeleton } from "@/components/ui/Skeleton";
import { useToast } from "@/components/ui/ToastProvider";
import { NoneYet } from "@/components/ui/NoneYet";
import { Can } from "@/permissions/Can";
import { PERMISSIONS } from "@/constants/permissions";
import { friendlyErrorMessage } from "@/utils/apiError";

export function PaymentProvidersPanel() {
  const queryClient = useQueryClient();
  const { push } = useToast();
  const [modalOpen, setModalOpen] = useState(false);
  const [name, setName] = useState("");
  const [code, setCode] = useState("");
  const [providerType, setProviderType] = useState("");

  const { data, isLoading } = useQuery({ queryKey: ["payment-providers"], queryFn: () => paymentProvidersApi.list({ page_size: 100 }) });

  const create = useMutation({
    mutationFn: () => paymentProvidersApi.create({ name, code, provider_type: providerType }),
    onSuccess: () => {
      void queryClient.invalidateQueries({ queryKey: ["payment-providers"] });
      push({ variant: "success", title: "Provider created" });
      setModalOpen(false);
      setName("");
      setCode("");
      setProviderType("");
    },
    onError: (err) => push({ variant: "error", title: "Couldn't create provider", description: friendlyErrorMessage(err) }),
  });

  return (
    <Card>
      <CardBody className="flex flex-col gap-3">
        <div className="flex justify-end">
          <Can code={PERMISSIONS.paymentProvider.create}>
            <Button size="sm" onClick={() => setModalOpen(true)}>
              <Plus className="h-4 w-4" /> Add Provider
            </Button>
          </Can>
        </div>

        {isLoading ? (
          <TableSkeleton cols={3} />
        ) : !data?.results.length ? (
          <NoneYet>No payment providers configured. Cash and manual methods don't need one.</NoneYet>
        ) : (
          <table className="w-full text-left text-sm">
            <thead className="text-xs text-slate-400">
              <tr>
                <th className="py-1.5">Name</th>
                <th className="py-1.5">Type</th>
                <th className="py-1.5">Status</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-100">
              {data.results.map((p) => (
                <tr key={p.id}>
                  <td className="py-1.5 font-medium text-slate-900">{p.name}</td>
                  <td className="py-1.5">{p.provider_type}</td>
                  <td className="py-1.5"><Badge status={p.is_active ? "success" : "neutral"}>{p.is_active ? "Active" : "Inactive"}</Badge></td>
                </tr>
              ))}
            </tbody>
          </table>
        )}
      </CardBody>

      <Modal
        open={modalOpen}
        onClose={() => setModalOpen(false)}
        title="Add Payment Provider"
        footer={
          <>
            <Button variant="outline" onClick={() => setModalOpen(false)}>Cancel</Button>
            <Button disabled={!name || !code || !providerType} loading={create.isPending} onClick={() => create.mutate()}>Create</Button>
          </>
        }
      >
        <div className="flex flex-col gap-4">
          <Input label="Name" required value={name} onChange={(e) => setName(e.target.value)} />
          <Input label="Code" required value={code} onChange={(e) => setCode(e.target.value)} />
          <Input label="Provider Type" required placeholder="e.g. stripe, esewa, khalti" value={providerType} onChange={(e) => setProviderType(e.target.value)} />
        </div>
      </Modal>
    </Card>
  );
}
