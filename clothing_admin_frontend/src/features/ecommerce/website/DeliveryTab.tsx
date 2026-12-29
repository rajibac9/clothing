import { Plus, X } from "lucide-react";

import { Button } from "@/components/ui/Button";
import { Card, CardBody, CardHeader } from "@/components/ui/Card";
import { Input, Select } from "@/components/ui/Field";
import { NoneYet } from "@/components/ui/NoneYet";
import { RemoveButton } from "@/components/ui/RemoveButton";
import { Switch } from "@/components/ui/Switch";
import type { DeliveryZone } from "@/types/website";
import { formatMoney } from "@/utils/format";
import { zoneCode } from "../websiteDraft";
import type { WebsiteTabProps } from "./types";

const MOST = 6;

export function DeliveryTab({ saved, draft, set }: WebsiteTabProps) {
  const zones = draft.delivery.zones;
  const setZones = (next: DeliveryZone[]) => set("delivery", { zones: next });
  const setZone = (i: number, zone: Partial<DeliveryZone>) => setZones(zones.map((z, n) => (n === i ? { ...z, ...zone } : z)));
  // An area's code is fixed once saved (orders carry it); until then it follows the name.
  const kept = new Set(saved.delivery?.zones.map((z) => z.code));
  const others = (i: number) => zones.filter((_, n) => n !== i).map((z) => z.code);
  const nameZone = (i: number, label: string) => setZone(i, kept.has(zones[i].code) ? { label } : { label, code: zoneCode(label, others(i)) });
  const main = saved.warehouses.find((w) => w.is_default);

  return (
    <>
      <Card>
        <CardHeader
          title="Where you deliver"
          description="Fees include VAT."
          action={
            zones.length < MOST && (
              <Button type="button" variant="outline" size="sm" onClick={() => setZones([...zones, { code: zoneCode("area", others(-1)), label: "", fee: "", eta: "", cod: true, districts: [], by_area: true }])}>
                <Plus className="h-4 w-4" /> Add an area
              </Button>
            )
          }
        />
        {zones.length === 0 && <NoneYet>No area yet.</NoneYet>}
        <div className="divide-y divide-slate-200">
          {zones.map((z, i) => (
            <div key={i} role="group" aria-label={z.label || "New area"} className="flex flex-col gap-3 px-4 py-5 sm:px-5">
              <div className="grid grid-cols-[1fr_1fr_auto] items-end gap-3 max-sm:[&>:first-child]:col-span-3 sm:grid-cols-[2fr_1fr_1fr_auto]">
                <Input label="Area" maxLength={60} placeholder="Kathmandu Valley" value={z.label} onChange={(e) => nameZone(i, e.target.value)} />
                <Input label="Fee (NPR)" inputMode="decimal" value={z.fee} onChange={(e) => setZone(i, { fee: e.target.value })} />
                <Input label="Takes" maxLength={24} placeholder="1–2 days" value={z.eta} onChange={(e) => setZone(i, { eta: e.target.value })} />
                <span className="flex h-10 items-center justify-end">
                  <RemoveButton what={z.label || "this area"} onRemove={() => setZones(zones.filter((_, n) => n !== i))} />
                </span>
              </div>
              <Districts
                chosen={z.districts}
                free={saved.districts.filter((d) => !zones.some((other) => other.districts.includes(d)))}
                onChange={(districts) => setZone(i, { districts })}
              />
              <div className="grid gap-x-10 sm:grid-cols-2">
                <Switch label="Cash on delivery" checked={z.cod} onChange={(cod) => setZone(i, { cod })} />
                <Switch
                  label="Follow Pick & Drop's price"
                  description={`${z.fee ? formatMoney(z.fee) : "Your fee"}, or theirs where it is higher`}
                  checked={z.by_area}
                  onChange={(by_area) => setZone(i, { by_area })}
                />
              </div>
            </div>
          ))}
        </div>
      </Card>

      <Card>
        <CardBody>
          <Select
            label="The website sells from"
            className="sm:max-w-sm"
            placeholder={main ? `${main.name} (your main warehouse)` : "Your main warehouse"}
            options={saved.warehouses.filter((w) => !w.is_default || w.id === draft.commerce.warehouse_id).map((w) => ({ value: w.id, label: w.name }))}
            value={draft.commerce.warehouse_id ?? ""}
            onChange={(e) => set("commerce", { warehouse_id: e.target.value || null })}
          />
        </CardBody>
      </Card>
    </>
  );
}

/** Which districts an area is. The rest of Nepal is the one area that names none. */
function Districts({ chosen, free, onChange }: { chosen: string[]; free: string[]; onChange: (districts: string[]) => void }) {
  return (
    <div className="flex flex-col gap-1.5">
      <span className="text-sm font-medium text-slate-800">Districts</span>
      <div className="flex flex-wrap items-center gap-1.5 text-sm">
        {chosen.length === 0 && <span className="mr-1.5 text-slate-500">All the others</span>}
        {chosen.map((d) => (
          <button key={d} type="button" aria-label={`Remove ${d}`} onClick={() => onChange(chosen.filter((c) => c !== d))} className="group inline-flex h-9 items-center gap-1.5 rounded-lg bg-slate-100 pr-2 pl-3 text-slate-800 hover:bg-slate-200">
            {d} <X className="h-3.5 w-3.5 text-slate-500 group-hover:text-slate-900" aria-hidden />
          </button>
        ))}
        <select aria-label="Add a district" className="h-9 w-40 rounded-lg border border-slate-300 px-2" value="" onChange={(e) => onChange([...chosen, e.target.value])}>
          <option value="" disabled>
            Add a district
          </option>
          {free.map((d) => (
            <option key={d}>{d}</option>
          ))}
        </select>
      </div>
    </div>
  );
}
