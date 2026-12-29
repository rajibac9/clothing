import { Plus } from "lucide-react";
import { Link } from "react-router-dom";

import { Button } from "@/components/ui/Button";
import { Card, CardBody } from "@/components/ui/Card";
import { Input, Select } from "@/components/ui/Field";
import { NoneYet } from "@/components/ui/NoneYet";
import { RemoveButton } from "@/components/ui/RemoveButton";
import { Switch } from "@/components/ui/Switch";
import type { Week } from "@/types/website";
import { formatDate } from "@/utils/format";
import { DAYS, newWeek } from "../websiteDraft";
import type { WebsiteTabProps } from "./types";

const FRONTAGES = [
  { value: "shutter", label: "Shop with a shutter" },
  { value: "mall", label: "Inside a mall" },
  { value: "upper-floor", label: "Upper floor" },
  { value: "kiosk", label: "Kiosk" },
  { value: "none", label: "No shop front" },
];

type ClosedDay = { date: string; label: string };

/** Each branch: on the website once it has hours. */
export function ShopsTab({ saved, draft, set }: WebsiteTabProps) {
  if (saved.branches.length === 0) {
    return (
      <Card>
        <NoneYet>
          No branch yet.{" "}
          <Link to="/app/settings/branches" className="font-medium text-brand-600 hover:underline">
            Add one
          </Link>
        </NoneYet>
      </Card>
    );
  }
  return (
    <>
      {saved.branches.map((branch) => {
        const week = draft.hours[branch.code];
        const place = draft.locations[branch.code] ?? {};
        const setPlace = (part: typeof place) => set("locations", { ...draft.locations, [branch.code]: { frontage: "shutter", ...place, ...part } });
        const setWeek = (next: Week) => set("hours", { ...draft.hours, [branch.code]: next });
        const where = [branch.street, branch.city].filter(Boolean).join(", ");
        const show = (on: boolean) => {
          if (on) {
            setWeek(newWeek());
            setPlace({});
          } else {
            const { [branch.code]: _, ...rest } = draft.hours;
            set("hours", rest);
          }
        };
        return (
          <Card key={branch.code}>
            <CardBody className="flex flex-col gap-5">
              <div className="flex items-start justify-between gap-4">
                <div>
                  <h2 className="text-base font-semibold text-slate-900">{branch.name}</h2>
                  {where ? (
                    <p className="mt-0.5 text-[13px] text-slate-500">{where}</p>
                  ) : (
                    <p className="mt-0.5 text-[13px] text-warning-700">
                      It needs a street and a city.{" "}
                      <Link to="/app/settings/branches" className="font-medium underline">
                        Add them
                      </Link>
                    </p>
                  )}
                </div>
                <Switch hideLabel label={`Show ${branch.name} on the website`} checked={!!week} onChange={show} />
              </div>
              {week && (
                <div className="grid gap-x-10 gap-y-6 lg:grid-cols-2">
                  <Hours name={branch.name} week={week} onChange={setWeek} />
                  <div className="flex flex-col gap-4">
                    <Select label="What is it like?" options={FRONTAGES} value={place.frontage ?? "shutter"} onChange={(e) => setPlace({ frontage: e.target.value })} />
                    <Input label="Landmark" placeholder="Opposite the bakery" maxLength={120} value={place.landmark ?? ""} onChange={(e) => setPlace({ landmark: e.target.value })} />
                    <ClosedDays days={draft.closures[branch.code] ?? []} onChange={(days) => set("closures", { ...draft.closures, [branch.code]: days })} />
                  </div>
                </div>
              )}
            </CardBody>
          </Card>
        );
      })}
    </>
  );
}

function Hours({ name, week, onChange }: { name: string; week: Week; onChange: (week: Week) => void }) {
  return (
    <section>
      <div className="mb-1 flex h-9 items-center justify-between gap-3">
        <h3 className="text-sm font-medium text-slate-800">Opening hours</h3>
        <Button type="button" size="sm" variant="ghost" onClick={() => onChange(Object.fromEntries(DAYS.map(({ key }) => [key, week.sun.map((s) => [...s])])) as unknown as Week)}>
          Every day like Sunday
        </Button>
      </div>
      <ul className="divide-y divide-slate-100">
        {DAYS.map(({ key, label }) => {
          const [first, ...rest] = week[key] ?? [];
          const time = (part: 0 | 1, value: string) => onChange({ ...week, [key]: [part === 0 ? [value, first[1]] : [first[0], value], ...rest] });
          return (
            <li key={key} className="flex min-h-13 flex-wrap items-center gap-x-3 gap-y-1 py-1.5 text-sm">
              <label className="flex h-9 w-28 cursor-pointer items-center gap-2.5 text-slate-800">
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
                <span className="flex items-center gap-2">
                  <input type="time" aria-label={`${label}, opens`} className="h-9 rounded-lg border border-slate-300 px-2" value={first[0]} onChange={(e) => time(0, e.target.value)} />
                  <span className="text-slate-500">to</span>
                  <input type="time" aria-label={`${label}, closes`} className="h-9 rounded-lg border border-slate-300 px-2" value={first[1]} onChange={(e) => time(1, e.target.value)} />
                </span>
              ) : (
                <span className="text-slate-500">Closed</span>
              )}
              {first && first[0] >= first[1] && <span className="text-[13px] text-danger-600">It closes before it opens.</span>}
            </li>
          );
        })}
      </ul>
    </section>
  );
}

function ClosedDays({ days, onChange }: { days: ClosedDay[]; onChange: (days: ClosedDay[]) => void }) {
  const change = (i: number, part: Partial<ClosedDay>) => onChange(days.map((d, n) => (n === i ? { ...d, ...part } : d)));
  return (
    <section className="flex flex-col gap-2">
      <h3 className="text-sm font-medium text-slate-800">Closed for a holiday</h3>
      {days.map((d, i) => (
        <div key={i} className="flex items-center gap-2">
          <input type="date" aria-label="Date" className="h-10 min-w-0 flex-1 rounded-lg border border-slate-300 px-2 text-sm" value={d.date} onChange={(e) => change(i, { date: e.target.value })} />
          <input aria-label="Reason" placeholder="Dashain" maxLength={40} className="h-10 min-w-0 flex-1 rounded-lg border border-slate-300 px-3 text-sm" value={d.label} onChange={(e) => change(i, { label: e.target.value })} />
          <RemoveButton what={d.label || (d.date ? formatDate(d.date) : "this day")} onRemove={() => onChange(days.filter((_, n) => n !== i))} />
        </div>
      ))}
      <div>
        <Button type="button" size="sm" variant="outline" onClick={() => onChange([...days, { date: "", label: "" }])}>
          <Plus className="h-4 w-4" /> Add a closed day
        </Button>
      </div>
    </section>
  );
}
