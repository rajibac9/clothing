import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { Gift, Plus } from "lucide-react";
import { useState } from "react";

import { loyaltyProgramsApi } from "@/api/services/loyalty";
import { StatusBadge } from "@/components/ui/StatusBadge";
import { Button } from "@/components/ui/Button";
import { Panel } from "@/components/patterns/Panel";
import { Input } from "@/components/ui/Field";
import { Modal } from "@/components/ui/Modal";
import { useToast } from "@/components/ui/ToastProvider";
import { Can } from "@/permissions/Can";
import { PERMISSIONS } from "@/constants/permissions";
import { useTenant } from "@/app/providers/TenantProvider";
import { friendlyErrorMessage } from "@/utils/apiError";
import { formatMoney } from "@/utils/format";

export function LoyaltyProgramsPanel() {
  const queryClient = useQueryClient();
  const { push } = useToast();
  const { tenant } = useTenant();
  const [modalOpen, setModalOpen] = useState(false);
  const [name, setName] = useState("");
  const [code, setCode] = useState("");
  const [pointsPerUnit, setPointsPerUnit] = useState("1");

  const { data } = useQuery({ queryKey: ["loyalty-programs"], queryFn: () => loyaltyProgramsApi.list({ page_size: 100 }) });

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
    <>
      <Panel
        title="Programs"
        description="How points are earned, and what they are worth."
        action={
          <Can code={PERMISSIONS.loyaltyProgram.create}>
          <Button onClick={() => setModalOpen(true)}><Plus className="h-4 w-4" /> Add program</Button>
        </Can>
        }
        icon={Gift}
        rows={data?.results}
        empty={{ title: "No program yet", description: "Say how many points a customer earns for each rupee. Everything else starts from there." }}
      >
          <table className="w-full text-left text-sm">
            <thead className="border-b border-slate-200 text-[13px] text-slate-500 [&_th]:font-medium">
              <tr>
                <th className="py-2.5">Name</th>
                <th className="py-2.5">Earned</th>
                <th className="py-2.5">One point is worth</th>
                <th className="py-2.5">Status</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-100">
              {data?.results.map((p) => (
                <tr key={p.id}>
                  <td className="py-2.5 font-medium text-slate-900">{p.name}</td>
                  <td className="py-2.5">{Number(p.points_per_currency_unit)} {p.points_name} for each {p.currency}</td>
                  <td className="py-2.5">{formatMoney(p.redemption_value_per_point, p.currency)}</td>
                  <td className="py-2.5">
                    <Can code={PERMISSIONS.loyaltyProgram.update} fallback={<StatusBadge value={p.is_active ? "active" : "inactive"} />}>
                      <button type="button" onClick={() => toggle.mutate({ id: p.id, active: p.is_active })} className="text-xs font-medium text-brand-600 hover:underline">
                        {p.is_active ? "Switch off" : "Switch on"}
                      </button>
                    </Can>
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
      </Panel>

      <Modal
        open={modalOpen}
        onClose={() => setModalOpen(false)}
        title="New program"
        footer={<><Button variant="outline" onClick={() => setModalOpen(false)}>Cancel</Button><Button disabled={!name || !code} loading={create.isPending} onClick={() => create.mutate()}>Create</Button></>}
      >
        <div className="flex flex-col gap-4">
          <Input label="Name" required value={name} onChange={(e) => setName(e.target.value)} />
          <Input label="Short code" hint="One word, like KALO" required value={code} onChange={(e) => setCode(e.target.value)} />
          <Input label="Points for each rupee" type="number" step="0.01" value={pointsPerUnit} onChange={(e) => setPointsPerUnit(e.target.value)} />
        </div>
      </Modal>
    </>
  );
}
