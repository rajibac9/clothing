import { Check } from "lucide-react";

import { useTenant } from "@/app/providers/TenantProvider";
import { Card, CardBody, CardHeader } from "@/components/ui/Card";
import { Input, Select } from "@/components/ui/Field";
import type { Colours } from "@/types/website";
import { cn } from "@/utils/cn";
import { hardToRead, PALETTES, sameColours } from "./colours";
import { ShopPreview } from "./ShopPreview";
import type { WebsiteTabProps } from "./types";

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

const COLOURS: { key: keyof Colours; label: string }[] = [
  { key: "ground", label: "Background" },
  { key: "ink", label: "Text" },
  { key: "stone", label: "Button" },
  { key: "earth", label: "Accent" },
];

const SHIRT = "M-7-6-3-8Q0-5 3-8L7-6 10 0 6 2V11H-6V2L-10 0Z";
const HOMES = [
  {
    value: "c-rack",
    label: "The Rack",
    description: "Clothes hang on rails",
    drawing: (
      <>
        <path d="M4 12H116" strokeWidth="2.5" />
        {[22, 47, 72, 97].map((x) => (
          <g key={x} transform={`translate(${x} 0)`}>
            <path d="M0 12V19" />
            <path d={SHIRT} transform="translate(0 32) scale(1.08)" />
          </g>
        ))}
      </>
    ),
  },
  {
    value: "b-shutter",
    label: "The Shutter",
    description: "Walk in through the shop door",
    drawing: (
      <>
        <path d="M18 62V6H102V62" strokeWidth="2.5" />
        <path d="M18 13H102M18 20H102M18 27H102" />
        <path d={SHIRT} transform="translate(60 45) scale(1.1)" />
        <path d="M6 62H114" />
      </>
    ),
  },
  {
    value: "a-gallery",
    label: "The Gallery",
    description: "Clothes on gallery walls",
    drawing: (
      <>
        <path d="M4 4 34 18H86L116 4M4 62 34 48H86L116 62M34 18V48M86 18V48" />
        <path d="M50 22H70V44H50Z" strokeWidth="2.5" />
        <path d="M11 17 24 22V43L11 49ZM109 17 96 22V43L109 49Z" />
      </>
    ),
  },
];

const TILE =
  "relative flex cursor-pointer flex-col rounded-lg border border-slate-300 transition-colors hover:border-slate-400 has-checked:border-primary has-checked:shadow-[inset_0_0_0_1px_var(--color-primary)] has-focus-visible:outline-2 has-focus-visible:outline-offset-2 has-focus-visible:outline-brand-500";

export function LookTab({ saved, draft, set }: WebsiteTabProps) {
  const { tenant } = useTenant();
  const c = draft.tokens;
  const unread = hardToRead(c);
  const hasFootLine = HAS_FOOT_LINE.includes(draft.archetype);

  return (
    <div className="grid items-start gap-4 lg:grid-cols-[minmax(0,1fr)_21rem]">
      <div className="flex min-w-0 flex-col gap-4">
        <Card>
          <CardHeader title="Home page" />
          <CardBody>
            <div role="radiogroup" aria-label="Home page" className="grid gap-3 sm:grid-cols-3">
              {HOMES.map((home) => (
                <label key={home.value} className={cn(TILE, "gap-3 p-3 max-sm:flex-row max-sm:items-center")}>
                  <input type="radio" name="home-page" className="sr-only" checked={draft.story === home.value} onChange={() => set("story", home.value)} />
                  <svg viewBox="0 0 120 66" aria-hidden fill="none" stroke="currentColor" strokeWidth="1.5" strokeLinejoin="round" className="w-full shrink-0 rounded-md bg-slate-100 max-sm:w-32 px-3 py-2.5 text-slate-500">
                    {home.drawing}
                  </svg>
                  <span>
                    <span className="block text-sm font-medium text-slate-900">{home.label}</span>
                    <span className="block text-[13px] leading-snug text-slate-500">{home.description}</span>
                  </span>
                </label>
              ))}
            </div>
          </CardBody>
        </Card>

        <Card>
          <CardHeader title="Colors" description="Four colors everywhere. The clothes bring the rest." />
          <CardBody className="flex flex-col gap-5">
            <div role="radiogroup" aria-label="Ready-made colors" className="grid grid-cols-3 gap-2 sm:grid-cols-6">
              {PALETTES.map(({ name, colours }) => {
                const chosen = sameColours(colours, c);
                return (
                  <label key={name} className={cn(TILE, "overflow-hidden")}>
                    <input type="radio" name="colors" className="sr-only" checked={chosen} onChange={() => set("tokens", colours)} />
                    <span aria-hidden className="flex h-12 items-end gap-1 rounded-t-[7px] p-1.5" style={{ background: colours.ground }}>
                      <span className="h-6 flex-1" style={{ background: colours.ink }} />
                      <span className="h-6 flex-1" style={{ background: colours.stone }} />
                      <span className="h-6 w-2" style={{ background: colours.earth }} />
                    </span>
                    <span className="flex items-center justify-between px-2 py-1.5 text-[13px] font-medium text-slate-800">
                      {name}
                      {chosen && <Check aria-hidden className="h-3.5 w-3.5 text-brand-600" />}
                    </span>
                  </label>
                );
              })}
            </div>
            <div className="grid grid-cols-2 gap-3 sm:grid-cols-4">
              {COLOURS.map(({ key, label }) => (
                <label key={key} className="flex min-w-0 cursor-pointer items-center gap-2.5">
                  <input type="color" value={c[key]} onChange={(e) => set("tokens", { ...c, [key]: e.target.value })} className="bare h-10 w-10 shrink-0 cursor-pointer appearance-none overflow-hidden rounded-lg border border-slate-300 bg-transparent p-0 [&::-webkit-color-swatch]:border-0 [&::-webkit-color-swatch-wrapper]:p-0" />
                  <span className="min-w-0">
                    <span className="block text-sm font-medium text-slate-800">{label}</span>
                    <span aria-hidden className="block font-mono text-xs text-slate-500">
                      {c[key]}
                    </span>
                  </span>
                </label>
              ))}
            </div>
            {unread.length > 0 && (
              <p role="alert" className="text-sm text-danger-600">
                {unread.join(" ")} Pick a darker or lighter one.
              </p>
            )}
          </CardBody>
        </Card>

        <Card>
          <CardHeader title="Words and first piece" />
          <CardBody className="grid gap-4 sm:grid-cols-2">
            <Select label="What kind of shop is it?" options={ARCHETYPES} value={draft.archetype} onChange={(e) => set("archetype", e.target.value)} />
            <Input label="Name in Nepali" lang="ne" maxLength={80} value={draft.brand_name_ne} onChange={(e) => set("brand_name_ne", e.target.value)} />
            <Select
              label="First piece shoppers see"
              placeholder="Let the website choose"
              options={saved.pieces.map((p) => ({ value: p.slug, label: p.name }))}
              value={draft.hero_piece ?? ""}
              onChange={(e) => set("hero_piece", e.target.value || null)}
            />
            {hasFootLine && (
              <Input label="One line for the foot of the page" maxLength={80} placeholder="Cut and sewn in Lalitpur." value={draft.colophon} onChange={(e) => set("colophon", e.target.value)} />
            )}
          </CardBody>
        </Card>
      </div>

      <div className="lg:sticky lg:top-4">
        <ShopPreview
          colours={c}
          name={tenant?.name ?? "Your shop"}
          nameNe={draft.brand_name_ne}
          piece={saved.pieces.find((p) => p.slug === draft.hero_piece) ?? saved.pieces[0]}
          footLine={hasFootLine ? draft.colophon : ""}
        />
      </div>
    </div>
  );
}
