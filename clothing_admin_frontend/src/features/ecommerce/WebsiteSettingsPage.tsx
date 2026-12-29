import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { CheckCircle2, Plus, Trash2, X } from "lucide-react";
import { useState, type ReactNode } from "react";
import { Link } from "react-router-dom";

import { websiteApi } from "@/api/services/website";
import { useTenant } from "@/app/providers/TenantProvider";
import { FullPageSpinner } from "@/components/layout/FullPageSpinner";
import { PageHeader } from "@/components/layout/PageHeader";
import { Alert } from "@/components/ui/Alert";
import { Button } from "@/components/ui/Button";
import { Card, CardBody, CardHeader } from "@/components/ui/Card";
import { Input, Select } from "@/components/ui/Field";
import { Switch } from "@/components/ui/Switch";
import { useToast } from "@/components/ui/ToastProvider";
import { PERMISSIONS } from "@/constants/permissions";
import { useCan } from "@/permissions/useCan";
import type { Colours, DeliveryZone, WebsiteSettings, Week } from "@/types/website";
import { friendlyErrorMessage } from "@/utils/apiError";
import { changesOf, DAYS, errorLines, newWeek, toDraft, zoneCode, type WebsiteDraft } from "./websiteDraft";

const KEY = ["settings", "website"];

const ARCHETYPES = [
  { value: "streetwear", label: "Streetwear" },
  { value: "formal", label: "Formal and tailoring" },
  { value: "minimal", label: "Everyday basics" },
  { value: "traditional", label: "Traditional" },
  { value: "bridal", label: "Bridal" },
  { value: "womenswear", label: "Womenswear" },
];
/** The other kinds have no place for the line at the foot of the page. */
const HAS_FOOT_LINE = ["traditional", "womenswear", "bridal"];
const STORIES = [
  { value: "c-rack", label: "The Rack: clothes hang on rails" },
  { value: "b-shutter", label: "The Shutter: walk in through the shop door" },
  { value: "a-gallery", label: "The Gallery: clothes on gallery walls" },
];
const FRONTAGES = [
  { value: "shutter", label: "Shop with a shutter" },
  { value: "mall", label: "Inside a mall" },
  { value: "upper-floor", label: "Upper floor" },
  { value: "kiosk", label: "Kiosk" },
  { value: "none", label: "No shop front" },
];
const FIXED_ELSEWHERE: Record<string, { to: string; label: string }> = {
  store: { to: "/app/settings/ecommerce", label: "E-commerce settings" },
  products: { to: "/app/products", label: "Products" },
};
const COLOURS: { key: keyof Colours; label: string }[] = [
  { key: "ground", label: "Background" },
  { key: "ink", label: "Text" },
  { key: "stone", label: "Buttons" },
  { key: "earth", label: "Small accents" },
];

export function WebsiteSettingsPage() {
  const { data, isError } = useQuery({ queryKey: KEY, queryFn: websiteApi.get });
  if (isError) return <Alert variant="danger">Couldn't load the website settings.</Alert>;
  if (!data) return <FullPageSpinner />;
  return <WebsiteForm saved={data} />;
}

function WebsiteForm({ saved }: { saved: WebsiteSettings }) {
  const queryClient = useQueryClient();
  const { push } = useToast();
  const { tenant, role } = useTenant();
  const isPlatformAdmin = role === "superadmin";
  const canEdit = useCan().can(PERMISSIONS.setting.update);
  const [draft, setDraft] = useState<WebsiteDraft>(() => toDraft(saved));
  const set = <K extends keyof WebsiteDraft>(key: K, value: WebsiteDraft[K]) => setDraft((d) => ({ ...d, [key]: value }));

  const changes = changesOf(draft, saved);
  const save = useMutation({
    mutationFn: () => websiteApi.update(changes),
    onSuccess: (fresh) => {
      queryClient.setQueryData(KEY, fresh);
      setDraft(toDraft(fresh));
      push({ variant: "success", title: "Saved. The website updates in a few seconds." });
    },
    onError: (err) => push({ variant: "error", title: "Couldn't save", description: friendlyErrorMessage(err) }),
  });
  const mistakes = save.isError ? errorLines(save.error) : [];

  const zones = draft.delivery.zones;
  const setZone = (i: number, zone: Partial<DeliveryZone>) => set("delivery", { zones: zones.map((z, n) => (n === i ? { ...z, ...zone } : z)) });
  // An area's code is fixed once saved (orders carry it); until then it follows the name.
  const kept = new Set(saved.delivery?.zones.map((z) => z.code));
  const nameZone = (i: number, label: string) =>
    setZone(i, kept.has(zones[i].code) ? { label } : { label, code: zoneCode(label, zones.filter((_, n) => n !== i).map((z) => z.code)) });
  const c = draft.tokens;

  return (
    <fieldset disabled={!canEdit || save.isPending} className="flex min-w-0 flex-col gap-4">
      <PageHeader
        title="Website"
        description="How your website looks, when you are open, and where you deliver."
        action={
          <Button disabled={Object.keys(changes).length === 0} loading={save.isPending} onClick={() => save.mutate()}>
            Save changes
          </Button>
        }
      />

      {saved.problems.length ? (
        <Alert variant="warning" title="Before shoppers can order">
          <ul className="mt-1 list-disc pl-4">
            {saved.problems.map((p) => (
              <li key={p.message}>
                {p.message}{" "}
                {FIXED_ELSEWHERE[p.section] && (
                  <Link to={FIXED_ELSEWHERE[p.section].to} className="font-medium underline">
                    {FIXED_ELSEWHERE[p.section].label}
                  </Link>
                )}
              </li>
            ))}
          </ul>
        </Alert>
      ) : (
        <Alert variant="success">Your website has everything it needs.</Alert>
      )}
      {mistakes.length > 0 && (
        <Alert variant="danger" title="Please fix these, then save again">
          <ul className="mt-1 list-disc pl-4">
            {mistakes.map((m) => (
              <li key={m}>{m}</li>
            ))}
          </ul>
        </Alert>
      )}

      <Section title="Look" description="Four colours are used everywhere. The clothes bring the rest.">
        <div className="grid gap-4 sm:grid-cols-2">
          <Select label="What kind of shop is it?" options={ARCHETYPES} value={draft.archetype} onChange={(e) => set("archetype", e.target.value)} />
          <Select label="Home page" options={STORIES} value={draft.story} onChange={(e) => set("story", e.target.value)} />
          <Input label="Name in Nepali" lang="ne" maxLength={80} value={draft.brand_name_ne} onChange={(e) => set("brand_name_ne", e.target.value)} />
          <Select
            label="First piece shoppers see"
            placeholder="Let the website choose"
            options={saved.pieces.map((p) => ({ value: p.slug, label: p.name }))}
            value={draft.hero_piece ?? ""}
            onChange={(e) => set("hero_piece", e.target.value || null)}
          />
        </div>
        <div className="grid grid-cols-2 gap-4 sm:grid-cols-4">
          {COLOURS.map(({ key, label }) => (
            <Input key={key} label={label} type="color" className="cursor-pointer p-1" value={c[key]} onChange={(e) => set("tokens", { ...c, [key]: e.target.value })} />
          ))}
        </div>
        <div className="flex flex-wrap items-center gap-4 rounded-lg border border-slate-200 px-5 py-4" style={{ background: c.ground, color: c.ink }}>
          <span className="h-2 w-2" style={{ background: c.earth }} />
          <span className="font-semibold">Linen shirt</span>
          <span>NPR 4,850</span>
          <span className="px-4 py-2 text-sm font-semibold" style={{ background: c.stone, color: c.ground }}>
            Add to Bag
          </span>
        </div>
      </Section>

      <Section title="Contact and promises" description="Shown on every page.">
        <div className="grid gap-4 sm:grid-cols-2">
          <Input
            label="WhatsApp number"
            required
            type="tel"
            placeholder="98XXXXXXXX"
            value={draft.contact.whatsapp}
            onChange={(e) => set("contact", { ...draft.contact, whatsapp: e.target.value })}
          />
          <Input
            label="Viber number"
            type="tel"
            hint="Only if you also use Viber."
            value={draft.contact.viber ?? ""}
            onChange={(e) => set("contact", { ...draft.contact, viber: e.target.value || null })}
          />
          <Input
            label="Days to return a piece"
            required
            type="number"
            min={7}
            max={365}
            hint="7 or more."
            value={draft.policy.return_days || ""}
            onChange={(e) => set("policy", { ...draft.policy, return_days: Number(e.target.value) })}
          />
          <Input
            label="Complaints phone"
            type="tel"
            value={draft.policy.complaints_phone ?? ""}
            onChange={(e) => set("policy", { ...draft.policy, complaints_phone: e.target.value || null })}
          />
          <Input
            label="Open since (AD)"
            type="number"
            min={1800}
            max={2200}
            hint={draft.since ? `BS ${draft.since.bs}` : "Leave empty if you'd rather not say."}
            value={draft.since?.ad ?? ""}
            onChange={(e) => set("since", e.target.value ? { ad: Number(e.target.value), bs: Number(e.target.value) + 57 } : null)}
          />
          {HAS_FOOT_LINE.includes(draft.archetype) && (
            <Input label="One line for the foot of the page" maxLength={80} placeholder="Cut and sewn in Lalitpur." value={draft.colophon} onChange={(e) => set("colophon", e.target.value)} />
          )}
          <Input
            label="DoCSCP registration number"
            maxLength={60}
            hint="E-commerce registration, if you have one."
            value={draft.legal.docscp_no ?? ""}
            onChange={(e) => set("legal", { ...draft.legal, docscp_no: e.target.value || null })}
          />
        </div>
      </Section>

      <Section title="Shops and opening hours" description="A branch appears on the website once it has hours.">
        {saved.branches.length === 0 && <p className="text-sm text-slate-500">Add a branch in Settings first.</p>}
        {saved.branches.map((branch) => {
          const week = draft.hours[branch.code];
          const place = draft.locations[branch.code] ?? {};
          const setWeek = (next: Week) => set("hours", { ...draft.hours, [branch.code]: next });
          return (
            <div key={branch.code} className="flex flex-col gap-3 rounded-lg border border-slate-200 p-4">
              <Switch
                label={branch.name}
                description={[branch.street, branch.city].filter(Boolean).join(", ") || "This branch has no street and city yet. Add them in Settings, Branches."}
                checked={!!week}
                onChange={(on) => {
                  if (on) {
                    setWeek(newWeek());
                    set("locations", { ...draft.locations, [branch.code]: { frontage: "shutter", ...place } });
                  } else {
                    const { [branch.code]: _, ...rest } = draft.hours;
                    set("hours", rest);
                  }
                }}
              />
              {week && (
                <>
                  <div className="grid gap-4 sm:grid-cols-2">
                    <Select
                      label="What is it like?"
                      options={FRONTAGES}
                      value={place.frontage ?? "shutter"}
                      onChange={(e) => set("locations", { ...draft.locations, [branch.code]: { ...place, frontage: e.target.value } })}
                    />
                    <Input
                      label="Landmark"
                      placeholder="Opposite the bakery"
                      maxLength={120}
                      value={place.landmark ?? ""}
                      onChange={(e) => set("locations", { ...draft.locations, [branch.code]: { frontage: "shutter", ...place, landmark: e.target.value } })}
                    />
                  </div>
                  <HoursEditor name={branch.name} week={week} onChange={setWeek} />
                  <ClosedDays days={draft.closures[branch.code] ?? []} onChange={(days) => set("closures", { ...draft.closures, [branch.code]: days })} />
                </>
              )}
            </div>
          );
        })}
      </Section>

      <Section title="Delivery" description="Fees include VAT. Shoppers pay cash on delivery only where you allow it.">
        <Select
          label="The website sells from"
          className="sm:max-w-sm"
          placeholder={`Default warehouse${saved.warehouses.find((w) => w.is_default) ? ` (${saved.warehouses.find((w) => w.is_default)!.name})` : ""}`}
          options={saved.warehouses.map((w) => ({ value: w.id, label: w.name }))}
          value={draft.commerce.warehouse_id ?? ""}
          onChange={(e) => set("commerce", { warehouse_id: e.target.value || null })}
        />
        {zones.map((z, i) => (
          <div key={i} role="group" aria-label={z.label || "New area"} className="grid items-end gap-3 rounded-lg border border-slate-200 p-4 sm:grid-cols-[2fr_1fr_1fr_auto_auto]">
            <Input label="Area" maxLength={60} placeholder="Kathmandu Valley" value={z.label} onChange={(e) => nameZone(i, e.target.value)} />
            <Input label="Fee (NPR)" inputMode="decimal" value={z.fee} onChange={(e) => setZone(i, { fee: e.target.value })} />
            <Input label="Takes" maxLength={24} placeholder="1–2 days" value={z.eta} onChange={(e) => setZone(i, { eta: e.target.value })} />
            <Switch label="Cash on delivery" checked={z.cod} onChange={(cod) => setZone(i, { cod })} />
            <Button type="button" variant="ghost" aria-label={`Remove ${z.label || "this area"}`} onClick={() => set("delivery", { zones: zones.filter((_, n) => n !== i) })}>
              <Trash2 className="h-4 w-4" />
            </Button>
            <Districts
              chosen={z.districts}
              free={saved.districts.filter((d) => !zones.some((other) => other.districts.includes(d)))}
              onChange={(districts) => setZone(i, { districts })}
            />
            <div className="sm:col-span-full">
              <Switch
                label="Follow Pick & Drop's price"
                description={`Shoppers pay ${z.fee ? `NPR ${z.fee}` : "your fee"}, or Pick & Drop's price where that is higher.`}
                checked={z.by_area}
                onChange={(by_area) => setZone(i, { by_area })}
              />
            </div>
          </div>
        ))}
        {zones.length < 6 && (
          <div>
            <Button
              type="button"
              variant="outline"
              size="sm"
              onClick={() => set("delivery", { zones: [...zones, { code: zoneCode("area", zones.map((z) => z.code)), label: "", fee: "", eta: "", cod: true, districts: [], by_area: true }] })}
            >
              <Plus className="h-4 w-4" /> Add an area
            </Button>
          </div>
        )}
      </Section>

      <Section title="Payment by QR" description="Shoppers scan one Fonepay code with nearly any bank app. The money goes straight to your own merchant account.">
        {!saved.fonepay_ready && (
          <Alert variant="info" title="This shop has no Fonepay merchant account here yet">
            Ask your bank for a Fonepay merchant account with dynamic QR. The platform admin then puts its keys on the server
            {isPlatformAdmin && tenant ? (
              <>
                {" "}
                for shop <code className="select-all break-all font-mono">{tenant.id}</code>
              </>
            ) : null}
            .
          </Alert>
        )}
        <Switch
          label="Shoppers can pay by QR"
          description="An order is held for 15 minutes and counts once it is paid."
          checked={draft.payments.online}
          disabled={!saved.fonepay_ready && !draft.payments.online}
          onChange={(online) => set("payments", { online, advance: online ? draft.payments.advance : "none" })}
        />
        <Switch
          label="Ask for the delivery fee first on cash orders"
          description="They pay the fee by QR when they order, and the rider collects the rest."
          checked={draft.payments.advance === "delivery"}
          disabled={!draft.payments.online}
          onChange={(on) => set("payments", { ...draft.payments, advance: on ? "delivery" : "none" })}
        />
      </Section>

      <Section title="Products on the website" description="Open a product and use its Website tab to show or hide it.">
        <p className="flex items-center gap-2 text-sm text-slate-700">
          <CheckCircle2 className="h-4 w-4 text-success-600" /> {saved.pieces.length} shown
        </p>
        {saved.hidden.length > 0 && (
          <details className="text-sm text-slate-600">
            <summary className="cursor-pointer font-medium">{saved.hidden.length} not shown, and why</summary>
            <ul className="mt-2 flex flex-col gap-1">
              {saved.hidden.map((h) => (
                <li key={h.slug}>
                  <span className="font-medium text-slate-800">{h.slug}</span>: {h.reason}
                </li>
              ))}
            </ul>
          </details>
        )}
      </Section>
    </fieldset>
  );
}

function Section({ title, description, children }: { title: string; description: string; children: ReactNode }) {
  return (
    <Card>
      <CardHeader title={title} description={description} />
      <CardBody className="flex flex-col gap-4">{children}</CardBody>
    </Card>
  );
}

/** Which districts an area is. The rest of Nepal is the one area that names none. */
function Districts({ chosen, free, onChange }: { chosen: string[]; free: string[]; onChange: (districts: string[]) => void }) {
  return (
    <div className="flex flex-wrap items-center gap-2 text-sm sm:col-span-full">
      <span className="font-medium text-slate-700">Districts</span>
      {chosen.length === 0 && <span className="text-slate-500">All the others</span>}
      {chosen.map((d) => (
        <button
          key={d}
          type="button"
          aria-label={`Remove ${d}`}
          onClick={() => onChange(chosen.filter((c) => c !== d))}
          className="inline-flex items-center gap-1.5 rounded-lg border border-slate-300 px-2.5 py-1.5 hover:bg-slate-50"
        >
          {d} <X className="h-3.5 w-3.5 text-slate-500" aria-hidden />
        </button>
      ))}
      <select aria-label="Add a district" className="h-9 rounded-lg border border-slate-300 bg-surface px-2" value="" onChange={(e) => onChange([...chosen, e.target.value])}>
        <option value="" disabled>
          Add a district
        </option>
        {free.map((d) => (
          <option key={d}>{d}</option>
        ))}
      </select>
    </div>
  );
}

function HoursEditor({ name, week, onChange }: { name: string; week: Week; onChange: (week: Week) => void }) {
  return (
    <div className="flex flex-col gap-2">
      {DAYS.map(({ key, label }) => {
        const [first, ...rest] = week[key] ?? [];
        const time = (part: 0 | 1, value: string) => onChange({ ...week, [key]: [part === 0 ? [value, first[1]] : [first[0], value], ...rest] });
        return (
          <div key={key} className="flex flex-wrap items-center gap-3 text-sm">
            <label className="flex w-32 items-center gap-2">
              <input
                type="checkbox"
                className="h-4 w-4"
                checked={!!first}
                aria-label={`${name} is open on ${label}`}
                onChange={(e) => onChange({ ...week, [key]: e.target.checked ? [["10:00", "19:00"]] : [] })}
              />
              {label}
            </label>
            {first ? (
              <>
                <input type="time" aria-label={`${label}, opens`} className="h-9 rounded-lg border border-slate-300 px-2" value={first[0]} onChange={(e) => time(0, e.target.value)} />
                <span>to</span>
                <input type="time" aria-label={`${label}, closes`} className="h-9 rounded-lg border border-slate-300 px-2" value={first[1]} onChange={(e) => time(1, e.target.value)} />
              </>
            ) : (
              <span className="text-slate-400">Closed</span>
            )}
          </div>
        );
      })}
      <div>
        <Button
          type="button"
          size="sm"
          variant="ghost"
          onClick={() => onChange(Object.fromEntries(DAYS.map(({ key }) => [key, week.sun.map((s) => [...s])])) as unknown as Week)}
        >
          Use Sunday's hours every day
        </Button>
      </div>
    </div>
  );
}

function ClosedDays({ days, onChange }: { days: { date: string; label: string }[]; onChange: (days: { date: string; label: string }[]) => void }) {
  const change = (i: number, part: Partial<{ date: string; label: string }>) => onChange(days.map((d, n) => (n === i ? { ...d, ...part } : d)));
  return (
    <div className="flex flex-col gap-2">
      <p className="text-sm font-medium text-slate-700">Closed for a holiday</p>
      {days.map((d, i) => (
        <div key={i} className="flex flex-wrap items-center gap-2">
          <input type="date" aria-label="Date" className="h-9 rounded-lg border border-slate-300 px-2 text-sm" value={d.date} onChange={(e) => change(i, { date: e.target.value })} />
          <input
            aria-label="Reason"
            placeholder="Dashain"
            maxLength={40}
            className="h-9 rounded-lg border border-slate-300 px-2 text-sm"
            value={d.label}
            onChange={(e) => change(i, { label: e.target.value })}
          />
          <Button type="button" size="sm" variant="ghost" aria-label={`Remove ${d.label || "this day"}`} onClick={() => onChange(days.filter((_, n) => n !== i))}>
            <Trash2 className="h-4 w-4" />
          </Button>
        </div>
      ))}
      <div>
        <Button type="button" size="sm" variant="outline" onClick={() => onChange([...days, { date: "", label: "" }])}>
          <Plus className="h-4 w-4" /> Add a closed day
        </Button>
      </div>
    </div>
  );
}
