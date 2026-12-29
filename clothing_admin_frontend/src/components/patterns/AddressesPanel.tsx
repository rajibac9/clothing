import { useMutation } from "@tanstack/react-query";
import { MapPin, Plus } from "lucide-react";
import { useState } from "react";

import { Badge } from "@/components/ui/Badge";
import { Button } from "@/components/ui/Button";
import { CountrySelect } from "@/components/ui/CountrySelect";
import { Input, Select } from "@/components/ui/Field";
import { Modal } from "@/components/ui/Modal";
import { RemoveButton } from "@/components/ui/RemoveButton";
import { useToast } from "@/components/ui/ToastProvider";
import { Can } from "@/permissions/Can";
import { friendlyErrorMessage } from "@/utils/apiError";
import { stillUsed } from "@/utils/stillUsed";
import { Panel } from "./Panel";

interface Address {
  id: number;
  address_type: string;
  label?: string;
  recipient_name?: string;
  address_line_1: string;
  address_line_2?: string;
  city: string;
  state_province?: string;
  postal_code?: string;
  country: string;
  phone?: string;
  is_primary: boolean;
  is_active?: boolean;
}

export interface AddressForm {
  address_type: string;
  recipient_name?: string;
  address_line_1: string;
  city: string;
  country: string;
  phone?: string;
  is_primary: boolean;
}

interface AddressesPanelProps {
  addresses: Address[] | undefined;
  types: { value: string; label: string }[];
  /** A customer's parcel goes to somebody by name, with a phone number. */
  toSomebody?: boolean;
  permissions: { create: string; delete: string };
  add: (form: AddressForm) => Promise<unknown>;
  remove: (id: number) => Promise<unknown>;
  onChanged: () => void;
}

/** The addresses of a customer, a supplier or an employee. */
export function AddressesPanel({ addresses, types, toSomebody, permissions, add, remove, onChanged }: AddressesPanelProps) {
  const { push } = useToast();
  const [adding, setAdding] = useState(false);
  const removing = useMutation({
    mutationFn: remove,
    onSuccess: () => {
      onChanged();
      push({ variant: "success", title: "Address removed" });
    },
    onError: (err) => push({ variant: "error", title: "Couldn't remove the address", description: friendlyErrorMessage(err) }),
  });
  const typeWords = (a: Address) => a.label || types.find((t) => t.value === a.address_type)?.label || "Address";

  return (
    <>
      <Panel
        title="Addresses"
        icon={MapPin}
        rows={addresses && stillUsed(addresses)}
        empty={{ title: "No addresses yet" }}
        action={
          <Can code={permissions.create}>
            <Button size="sm" variant="outline" onClick={() => setAdding(true)}>
              <Plus className="h-4 w-4" /> Add address
            </Button>
          </Can>
        }
      >
        <ul className="grid gap-x-10 divide-y divide-slate-100 lg:grid-cols-2 lg:divide-y-0">
          {stillUsed(addresses).map((a) => (
            <li key={a.id} className="flex items-start gap-3 py-3 text-sm">
              <MapPin aria-hidden className="mt-0.5 h-4 w-4 shrink-0 text-slate-400" />
              <div className="min-w-0 flex-1">
                <p className="flex flex-wrap items-center gap-2 font-medium text-slate-900">
                  {typeWords(a)}
                  {a.is_primary && <Badge status="info">Main</Badge>}
                </p>
                <p className="mt-0.5 text-slate-600">{[a.recipient_name, a.address_line_1, a.address_line_2, a.city, a.state_province, a.postal_code, a.country].filter(Boolean).join(", ") || "Nothing written"}</p>
                {a.phone && <p className="text-slate-500">{a.phone}</p>}
              </div>
              <Can code={permissions.delete}>
                <RemoveButton what={`the address ${typeWords(a)}`} onRemove={() => removing.mutate(a.id)} />
              </Can>
            </li>
          ))}
        </ul>
      </Panel>
      {adding && (
        <AddressModal
          types={types}
          toSomebody={toSomebody}
          first={!stillUsed(addresses).length}
          add={add}
          onClose={() => setAdding(false)}
          onAdded={() => {
            onChanged();
            setAdding(false);
          }}
        />
      )}
    </>
  );
}

function AddressModal({ types, toSomebody, first, add, onClose, onAdded }: Pick<AddressesPanelProps, "types" | "toSomebody" | "add"> & { first: boolean; onClose: () => void; onAdded: () => void }) {
  const { push } = useToast();
  const [form, setForm] = useState<AddressForm>({ address_type: types[0].value, address_line_1: "", city: "", country: "NP", is_primary: first });
  const set = (change: Partial<AddressForm>) => setForm((f) => ({ ...f, ...change }));
  const saving = useMutation({
    mutationFn: () => add(form),
    onSuccess: () => {
      onAdded();
      push({ variant: "success", title: "Address added" });
    },
    onError: (err) => push({ variant: "error", title: "Couldn't add the address", description: friendlyErrorMessage(err) }),
  });

  return (
    <Modal
      open
      onClose={onClose}
      title="Add an address"
      footer={
        <>
          <Button variant="outline" onClick={onClose}>
            Cancel
          </Button>
          <Button disabled={!form.address_line_1.trim() && !form.city.trim()} loading={saving.isPending} onClick={() => saving.mutate()}>
            Add address
          </Button>
        </>
      }
    >
      <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
        <Select label="Used for" options={types} value={form.address_type} onChange={(e) => set({ address_type: e.target.value })} className="sm:max-w-none" />
        <CountrySelect value={form.country} onChange={(country) => set({ country })} />
        {toSomebody && <Input label="Who receives it" value={form.recipient_name ?? ""} onChange={(e) => set({ recipient_name: e.target.value })} />}
        {toSomebody && <Input label="Phone" value={form.phone ?? ""} onChange={(e) => set({ phone: e.target.value })} />}
        <Input label="Street or tole" value={form.address_line_1} onChange={(e) => set({ address_line_1: e.target.value })} />
        <Input label="City" value={form.city} onChange={(e) => set({ city: e.target.value })} />
        <label className="flex items-center gap-2 text-sm text-slate-700 sm:col-span-2">
          <input type="checkbox" checked={form.is_primary} onChange={(e) => set({ is_primary: e.target.checked })} /> This is the main address
        </label>
      </div>
    </Modal>
  );
}
