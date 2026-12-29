import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { Plus } from "lucide-react";
import { useState } from "react";

import { loyaltyProgramsApi, loyaltyTiersApi } from "@/api/services/loyalty";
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

export function LoyaltyTiersPanel() {
  const queryClient = useQueryClient();
  const { push } = useToast();
  const [modalOpen, setModalOpen] = useState(false);
  const [programId, setProgramId] = useState("");
  const [name, setName] = useState("");
  const [code, setCode] = useState("");
  const [minPoints, setMinPoints] = useState("0");
  const [multiplier, setMultiplier] = useState("1.00");

  const { data: programs } = useQuery({ queryKey: ["loyalty-programs", "options"], queryFn: () => loyaltyProgramsApi.list({ page_size: 100 }) });
  const { data: tiers, isLoading } = useQuery({ queryKey: ["loyalty-tiers"], queryFn: () => loyaltyTiersApi.list({ page_size: 100 }) });

  const create = useMutation({
    mutationFn: () => loyaltyTiersApi.create({ program_id: programId, name, code, minimum_lifetime_points: Number(minPoints), points_multiplier: multiplier }),
    onSuccess: () => {
      void queryClient.invalidateQueries({ queryKey: ["loyalty-tiers"] });
      push({ variant: "success", title: "Tier created" });
      setModalOpen(false);
      setName("");
      setCode("");
    },
    onError: (err) => push({ variant: "error", title: "Couldn't create tier", description: friendlyErrorMessage(err) }),
  });

  const remove = useMutation({
    mutationFn: (id: string) => loyaltyTiersApi.remove(id),
    onSuccess: () => {
      void queryClient.invalidateQueries({ queryKey: ["loyalty-tiers"] });
      push({ variant: "success", title: "Tier removed" });
    },
    onError: (err) => push({ variant: "error", title: "Couldn't remove tier", description: friendlyErrorMessage(err) }),
  });

  const programOptions = (programs?.results ?? []).map((p) => ({ value: p.id, label: p.name }));

  return (
    <Card>
      <CardBody className="flex flex-col gap-3">
        <div className="flex justify-end">
          <Can code={PERMISSIONS.loyaltyTier.create}>
            <Button size="sm" onClick={() => setModalOpen(true)}><Plus className="h-4 w-4" /> New Tier</Button>
          </Can>
        </div>
        {isLoading ? (
          <TableSkeleton cols={4} />
        ) : !tiers?.results.length ? (
          <NoneYet>No tiers configured yet.</NoneYet>
        ) : (
          <table className="w-full text-left text-sm">
            <thead className="text-xs text-slate-400">
              <tr>
                <th className="py-1.5">Tier</th>
                <th className="py-1.5">Min. Lifetime Points</th>
                <th className="py-1.5">Multiplier</th>
                <th className="py-1.5" />
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-100">
              {[...tiers.results].sort((a, b) => a.sort_order - b.sort_order).map((t) => (
                <tr key={t.id}>
                  <td className="py-1.5 font-medium text-slate-900">{t.name}</td>
                  <td className="py-1.5">{t.minimum_lifetime_points}</td>
                  <td className="py-1.5">{t.points_multiplier}x</td>
                  <td className="py-1.5 text-right">
                    <Can code={PERMISSIONS.loyaltyTier.delete}>
                      <button type="button" onClick={() => remove.mutate(t.id)} className="text-xs font-medium text-danger-600 hover:underline">Remove</button>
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
        title="New Loyalty Tier"
        footer={<><Button variant="outline" onClick={() => setModalOpen(false)}>Cancel</Button><Button disabled={!programId || !name || !code} loading={create.isPending} onClick={() => create.mutate()}>Create</Button></>}
      >
        <div className="flex flex-col gap-4">
          <Select label="Program" required placeholder="Select program" options={programOptions} value={programId} onChange={(e) => setProgramId(e.target.value)} />
          <Input label="Name" required value={name} onChange={(e) => setName(e.target.value)} />
          <Input label="Code" required value={code} onChange={(e) => setCode(e.target.value)} />
          <Input label="Minimum Lifetime Points" type="number" value={minPoints} onChange={(e) => setMinPoints(e.target.value)} />
          <Input label="Points Multiplier" type="number" step="0.01" value={multiplier} onChange={(e) => setMultiplier(e.target.value)} />
        </div>
      </Modal>
    </Card>
  );
}
