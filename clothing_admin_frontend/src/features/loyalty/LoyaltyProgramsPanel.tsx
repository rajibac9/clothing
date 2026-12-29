import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { Plus } from "lucide-react";
import { useState } from "react";

import { loyaltyProgramsApi } from "@/api/services/loyalty";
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
import { useTenant } from "@/app/providers/TenantProvider";
import { friendlyErrorMessage } from "@/utils/apiError";

export function LoyaltyProgramsPanel() {
  const queryClient = useQueryClient();
  const { push } = useToast();
  const { tenant } = useTenant();
  const [modalOpen, setModalOpen] = useState(false);
  const [name, setName] = useState("");
  const [code, setCode] = useState("");
  const [pointsPerUnit, setPointsPerUnit] = useState("1");

  const { data, isLoading } = useQuery({ queryKey: ["loyalty-programs"], queryFn: () => loyaltyProgramsApi.list({ page_size: 100 }) });

  const create = useMutation({
    mutationFn: () => loyaltyProgramsApi.create({ name, code, currency: tenant?.currency ?? "NPR", points_per_currency_unit: pointsPerUnit }),
    onSuccess: () => {
      void queryClient.invalidateQueries({ queryKey: ["loyalty-programs"] });
      push({ variant: "success", title: "Program created" });
      setModalOpen(false);
      setName("");
      setCode("");
    },
    onError: (err) => push({ variant: "error", title: "Couldn't create program", description: friendlyErrorMessage(err) }),
  });

  const toggle = useMutation({
    mutationFn: ({ id, active }: { id: string; active: boolean }) => (active ? loyaltyProgramsApi.deactivate(id) : loyaltyProgramsApi.activate(id)),
    onSuccess: () => {
      void queryClient.invalidateQueries({ queryKey: ["loyalty-programs"] });
      push({ variant: "success", title: "Program updated" });
    },
    onError: (err) => push({ variant: "error", title: "Couldn't update program", description: friendlyErrorMessage(err) }),
  });

  return (
    <Card>
      <CardBody className="flex flex-col gap-3">
        <div className="flex justify-end">
          <Can code={PERMISSIONS.loyaltyProgram.create}>
            <Button size="sm" onClick={() => setModalOpen(true)}><Plus className="h-4 w-4" /> New Program</Button>
          </Can>
        </div>
        {isLoading ? (
          <TableSkeleton cols={4} />
        ) : !data?.results.length ? (
          <NoneYet>No loyalty programs yet.</NoneYet>
        ) : (
          <table className="w-full text-left text-sm">
            <thead className="text-xs text-slate-400">
              <tr>
                <th className="py-1.5">Name</th>
                <th className="py-1.5">Points Rate</th>
                <th className="py-1.5">Redemption Value</th>
                <th className="py-1.5">Status</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-100">
              {data.results.map((p) => (
                <tr key={p.id}>
                  <td className="py-1.5 font-medium text-slate-900">{p.name} <span className="ml-1 text-xs text-slate-400">{p.code}</span></td>
                  <td className="py-1.5">{p.points_per_currency_unit} {p.points_name}/{p.currency}</td>
                  <td className="py-1.5">{p.redemption_value_per_point} {p.currency}/pt</td>
                  <td className="py-1.5">
                    <Can code={PERMISSIONS.loyaltyProgram.update} fallback={<Badge status={p.is_active ? "success" : "neutral"}>{p.is_active ? "Active" : "Inactive"}</Badge>}>
                      <button type="button" onClick={() => toggle.mutate({ id: p.id, active: p.is_active })} className="text-xs font-medium text-brand-600 hover:underline">
                        {p.is_active ? "Deactivate" : "Activate"}
                      </button>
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
        title="New Loyalty Program"
        footer={<><Button variant="outline" onClick={() => setModalOpen(false)}>Cancel</Button><Button disabled={!name || !code} loading={create.isPending} onClick={() => create.mutate()}>Create</Button></>}
      >
        <div className="flex flex-col gap-4">
          <Input label="Name" required value={name} onChange={(e) => setName(e.target.value)} />
          <Input label="Code" required value={code} onChange={(e) => setCode(e.target.value)} />
          <Input label="Points per Currency Unit" type="number" step="0.01" value={pointsPerUnit} onChange={(e) => setPointsPerUnit(e.target.value)} />
        </div>
      </Modal>
    </Card>
  );
}
