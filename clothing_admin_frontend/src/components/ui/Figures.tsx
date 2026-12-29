import type { ReactNode } from "react";
import { Link } from "react-router-dom";

import { cn } from "@/utils/cn";

type Tone = "good" | "warn" | "bad";

const NOTE: Record<Tone, string> = { good: "text-success-600", warn: "text-warning-700", bad: "text-danger-600" };

/** Paisa matter less than rupees: they are written smaller and quieter. */
export function Amount({ children }: { children: string }) {
  const cut = /^(.*\d)(\.\d\d)$/.exec(children);
  if (!cut) return <>{children}</>;
  return (
    <>
      {cut[1]}
      <span className="text-[0.72em] font-medium text-slate-400">{cut[2]}</span>
    </>
  );
}

/** Figures that belong together lie side by side on one card. */
export function Figures({ className, children }: { className?: string; children: ReactNode }) {
  return <dl className={cn("grid grid-cols-2 overflow-hidden rounded-xl border border-slate-200 bg-surface shadow-card", className)}>{children}</dl>;
}

/** One figure. Only a problem gets a colour. From a crore up it is written smaller, to stay beside its neighbour. */
export function Figure({ label, value, note, tone, warn, to }: { label: string; value: string; note?: ReactNode; tone?: Tone; warn?: boolean; to?: string }) {
  return (
    <div className={cn("relative px-4 py-4 shadow-[1px_1px_0_0_var(--color-slate-200)] sm:px-5", to && "transition-colors hover:bg-slate-50")}>
      <dt className="text-[13px] text-slate-500">
        {to ? (
          <Link to={to} className="after:absolute after:inset-0 hover:text-slate-900">
            {label}
          </Link>
        ) : (
          label
        )}
      </dt>
      <dd className={cn("wide mt-1 leading-tight font-semibold", value.length > 13 ? "text-lg" : "text-xl sm:text-2xl", warn ? "text-warning-700" : "text-slate-900")}>
        <Amount>{value}</Amount>
      </dd>
      {note && <dd className={cn("mt-1 text-[13px] leading-snug", tone ? NOTE[tone] : "text-slate-500")}>{note}</dd>}
    </div>
  );
}
