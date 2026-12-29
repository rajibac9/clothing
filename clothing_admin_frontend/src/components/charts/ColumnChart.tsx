import { useId, useState, type KeyboardEvent } from "react";

import { cn } from "@/utils/cn";

export interface Column {
  key: string;
  /** Under the axis, when there is room. */
  label: string;
  /** In the tooltip and the table. */
  name: string;
  value: number;
  /** A second fact for the tooltip and the table, such as "3 orders". */
  note?: string;
}

/** A round number at or a little above the largest value, and steps down to 0. */
export function axisSteps(max: number): number[] {
  if (max <= 0) return [0];
  const size = 10 ** Math.floor(Math.log10(max));
  const top = [1, 1.5, 2, 3, 4, 5, 8, 10].map((n) => n * size).find((n) => n >= max)!;
  return [top, top / 2, 0];
}

const compact = new Intl.NumberFormat("en-US", { notation: "compact", maximumFractionDigits: 1 });

/**
 * Amounts over time, one series. Every column answers to the mouse, to touch
 * and to the arrow keys, and the same figures are there as a table.
 */
export function ColumnChart({ title, columns, format, dimmed }: { title: string; columns: Column[]; format: (n: number) => string; dimmed?: boolean }) {
  const [at, setAt] = useState<number | null>(null);
  const [asTable, setAsTable] = useState(false);
  const id = useId();
  const steps = axisSteps(Math.max(0, ...columns.map((c) => c.value)));
  const top = steps[0] || 1;
  const every = Math.ceil(columns.length / 7);
  const shown = at === null ? null : columns[at];

  const onKeyDown = (e: KeyboardEvent) => {
    const to = { ArrowRight: (at ?? -1) + 1, ArrowLeft: (at ?? columns.length) - 1, Home: 0, End: columns.length - 1 }[e.key];
    if (e.key === "Escape") setAt(null);
    if (to === undefined) return;
    e.preventDefault();
    setAt(Math.max(0, Math.min(columns.length - 1, to)));
  };

  return (
    <div className={cn("transition-opacity", dimmed && "opacity-55")}>
      {asTable ? (
        <div className="max-h-56 overflow-y-auto" tabIndex={0} role="region" aria-label={title}>
          <table className="w-full text-sm">
            <tbody className="divide-y divide-slate-100">
              {columns.map((c) => (
                <tr key={c.key}>
                  <th scope="row" className="py-1.5 text-left font-normal text-slate-600">
                    {c.name}
                  </th>
                  <td className="py-1.5 text-right text-slate-500">{c.note}</td>
                  <td className="py-1.5 pl-4 text-right font-medium text-slate-900">{format(c.value)}</td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      ) : (
        <div
          role="group"
          tabIndex={0}
          aria-label={`${title}. Use the left and right arrow keys to read each one.`}
          aria-describedby={id}
          onKeyDown={onKeyDown}
          onBlur={() => setAt(null)}
          onPointerLeave={() => setAt(null)}
          className="relative h-56 rounded-lg pt-2 pb-6 pl-11"
        >
          <div className="relative h-full">
            {steps.map((step) => (
              <div key={step} className="absolute inset-x-0 h-px bg-slate-200" style={{ bottom: `${(step / top) * 100}%` }}>
                <span className="absolute -top-2 right-full pr-2.5 text-[11px] leading-4 tabular-nums text-slate-500">{compact.format(step)}</span>
              </div>
            ))}
            <div className="absolute inset-0 flex">
              {columns.map((c, i) => (
                <div key={c.key} onPointerEnter={() => setAt(i)} onPointerDown={() => setAt(i)} className="relative flex h-full min-w-0 flex-1 items-end justify-center px-0.5">
                  <div
                    // A day without sales keeps its place on the line.
                    className={cn("w-full max-w-7 rounded-t-[4px] transition-colors", c.value <= 0 ? "bg-slate-300" : i === at ? "bg-brand-400" : "bg-primary", at !== null && i !== at && "opacity-60")}
                    style={{ height: c.value > 0 ? `max(4px, ${(c.value / top) * 100}%)` : 2 }}
                  />
                  {(columns.length - 1 - i) % every === 0 && (
                    <span className="absolute top-full left-1/2 -translate-x-1/2 pt-1.5 text-[11px] whitespace-nowrap text-slate-500">{c.label}</span>
                  )}
                </div>
              ))}
            </div>
            {shown && at !== null && (
              <div
                className="pointer-events-none absolute z-10 -translate-y-full rounded-lg border border-slate-200 bg-raised px-3 py-2 text-xs whitespace-nowrap shadow-pop"
                style={{
                  bottom: "auto",
                  top: `${Math.max(24, 100 - (shown.value / top) * 100 - 3)}%`,
                  ...(at > columns.length / 2 ? { right: `${100 - ((at + 0.5) / columns.length) * 100}%` } : { left: `${((at + 0.5) / columns.length) * 100}%` }),
                }}
              >
                <p className="text-sm font-semibold text-slate-900">{format(shown.value)}</p>
                <p className="text-slate-500">
                  {shown.name}
                  {shown.note && `, ${shown.note}`}
                </p>
              </div>
            )}
          </div>
        </div>
      )}
      <p id={id} aria-live="polite" className="sr-only">
        {shown && !asTable ? `${shown.name}: ${format(shown.value)}${shown.note ? `, ${shown.note}` : ""}` : ""}
      </p>
      <button type="button" onClick={() => setAsTable((t) => !t)} className="mt-2 rounded text-xs text-slate-500 hover:text-slate-900 hover:underline">
        {asTable ? "Show as a chart" : "Show as a table"}
      </button>
    </div>
  );
}
