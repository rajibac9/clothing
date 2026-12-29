import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { Banknote, CreditCard, Landmark, Plus, Smartphone, Wallet, type LucideIcon } from "lucide-react";
import { useState } from "react";

import { paymentMethodsApi } from "@/api/services/payments";
import { Panel } from "@/components/patterns/Panel";
import { Button } from "@/components/ui/Button";
import { Input, Select } from "@/components/ui/Field";
import { Modal } from "@/components/ui/Modal";
import { StatusBadge } from "@/components/ui/StatusBadge";
import { Switch } from "@/components/ui/Switch";
import { useToast } from "@/components/ui/ToastProvider";
import { PERMISSIONS } from "@/constants/permissions";
import { Can } from "@/permissions/Can";
import { friendlyErrorMessage } from "@/utils/apiError";
import { shortCode } from "@/utils/shortCode";

const KINDS: { value: string; label: string; icon: LucideIcon }[] = [
  { value: "cash", label: "Cash", icon: Banknote },
  { value: "card", label: "Card", icon: CreditCard },
  { value: "bank_transfer", label: "Bank transfer", icon: Landmark },
  { value: "mobile_wallet", label: "Wallet or QR", icon: Smartphone },
  { value: "other", label: "Something else", icon: Wallet },
];

/** The ways to pay that staff can choose at the till and on an order. */
export function PaymentMethodsPanel() {
  const queryClient = useQueryClient();
  const { push } = useToast();
  const [adding, setAdding] = useState(false);
  const { data } = useQuery({ queryKey: ["payment-methods"], queryFn: () => paymentMethodsApi.list({ page_size: 100 }) });
  const refresh = () => void queryClient.invalidateQueries({ queryKey: ["payment-methods"] });

  const toggle = useMutation({
    mutationFn: ({ id, active }: { id: string; active: boolean }) => (active ? paymentMethodsApi.deactivate(id) : paymentMethodsApi.activate(id)),
    onSuccess: refresh,
    onError: (err) => push({ variant: "error", title: "Couldn't change it", description: friendlyErrorMessage(err) }),
  });

  return (
    <>
      <Panel
        title="Ways to pay"
        description="Staff choose one of these when they write down a payment."
        icon={Wallet}
        rows={data?.results}
        empty={{ title: "No ways to pay yet" }}
        action={
          <Can code={PERMISSIONS.paymentMethodAdmin.create}>
            <Button size="sm" variant="outline" onClick={() => setAdding(true)}>
              <Plus className="h-4 w-4" /> Add a way to pay
            </Button>
          </Can>
        }
      >
        <ul className="divide-y divide-slate-100">
          {data?.results.map((m) => {
            const kind = KINDS.find((k) => k.value === m.method_type) ?? KINDS[KINDS.length - 1];
            return (
              <li key={m.id} className="flex items-center gap-4 py-2 text-sm">
                <kind.icon aria-hidden className="h-5 w-5 shrink-0 text-slate-400" strokeWidth={1.75} />
                <div className="min-w-0 flex-1">
                  <p className="font-medium text-slate-900">{m.name}</p>
                  {kind.value !== "other" && m.name.toLowerCase() !== kind.label.toLowerCase() && <p className="text-[13px] text-slate-500">{kind.label}</p>}
                </div>
                <Can code={PERMISSIONS.paymentMethodAdmin.update} fallback={<StatusBadge value={m.is_active ? "active" : "inactive"} />}>
                  <Switch checked={m.is_active} onChange={() => toggle.mutate({ id: m.id, active: m.is_active })} label={`Use ${m.name}`} hideLabel />
                </Can>
              </li>
            );
          })}
        </ul>
      </Panel>
      {adding && (
        <AddModal
          onClose={() => setAdding(false)}
          onAdded={() => {
            refresh();
            setAdding(false);
          }}
        />
      )}
    </>
  );
}

function AddModal({ onClose, onAdded }: { onClose: () => void; onAdded: () => void }) {
  const { push } = useToast();
  const [name, setName] = useState("");
  const [kind, setKind] = useState("mobile_wallet");
  const saving = useMutation({
    mutationFn: () => paymentMethodsApi.create({ name: name.trim(), code: shortCode(name), method_type: kind }),
    onSuccess: () => {
      onAdded();
      push({ variant: "success", title: `${name.trim()} added` });
    },
    onError: (err) => push({ variant: "error", title: "Couldn't add it", description: friendlyErrorMessage(err) }),
  });

  return (
    <Modal
      open
      onClose={onClose}
      title="Add a way to pay"
      footer={
        <>
          <Button variant="outline" onClick={onClose}>
            Cancel
          </Button>
          <Button disabled={!name.trim()} loading={saving.isPending} onClick={() => saving.mutate()}>
            Add
          </Button>
        </>
      }
    >
      <div className="flex flex-col gap-4">
        <Input label="Name" required placeholder="Khalti" hint="Staff see this name. Adding it here doesn't take money by itself." value={name} onChange={(e) => setName(e.target.value)} />
        <Select label="Kind" options={KINDS.map(({ value, label }) => ({ value, label }))} value={kind} onChange={(e) => setKind(e.target.value)} />
      </div>
    </Modal>
  );
}
