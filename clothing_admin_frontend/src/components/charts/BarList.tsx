export interface Bar {
  key: string;
  label: string;
  value: number;
  note?: string;
}

/** Amounts by name, largest first. Every value is written out, so there is
 * nothing to hover for. */
export function BarList({ bars, format }: { bars: Bar[]; format: (n: number) => string }) {
  const top = Math.max(1, ...bars.map((b) => b.value));
  return (
    <ul className="flex flex-col gap-3.5">
      {bars.map((b) => (
        <li key={b.key} className="text-sm">
          <div className="flex items-baseline justify-between gap-3">
            <span className="min-w-0 truncate text-slate-700">{b.label}</span>
            <span className="shrink-0 font-medium tabular-nums text-slate-900">{format(b.value)}</span>
          </div>
          <div className="mt-1.5 h-2 rounded-full bg-slate-100">
            <div className="h-full rounded-full bg-primary" style={{ width: `${(b.value / top) * 100}%` }} />
          </div>
          {b.note && <p className="mt-1 text-[13px] text-slate-500">{b.note}</p>}
        </li>
      ))}
    </ul>
  );
}
