import { useId, useMemo } from "react";

import { cn } from "@/utils/cn";

import { clothOf, LOOM, weaveOf, type Cloth } from "./weave";

export function Threads({ name, cloth }: { name: string; cloth: Cloth }) {
  const rows = useMemo(() => weaveOf(name), [name]);
  return (
    <>
      {rows.flatMap((row, y) => row.map((t, x) => t > 0 && <rect key={`${x} ${y}`} x={x} y={y} width="1.02" height="1.02" fill={t === 1 ? cloth.thread : cloth.accent} />))}
    </>
  );
}

/** The shop's own weave, beside its name. The name is always written too. */
export function ShopMark({ name, className = "h-8 w-8 rounded-lg" }: { name: string; className?: string }) {
  const cloth = clothOf(name);
  return (
    <svg aria-hidden viewBox={`-1 -1 ${LOOM + 2} ${LOOM + 2}`} className={cn("shrink-0", className)} style={{ background: cloth.ground }}>
      <Threads name={name} cloth={cloth} />
    </svg>
  );
}

/** The label sewn into the shop's clothes: its name on its cloth. */
export function ShopLabel({ name, city, placeholder, className }: { name: string; city?: string; placeholder?: string; className?: string }) {
  const id = useId();
  const cloth = clothOf(name);
  const written = name.trim();
  const band = (
    <svg aria-hidden className="h-7 w-full">
      <rect width="100%" height="100%" fill={`url(#${id})`} />
    </svg>
  );
  return (
    <div className={cn("relative overflow-hidden rounded-lg text-[#fbf5e9] shadow-pop transition-colors duration-500", className)} style={{ backgroundColor: cloth.ground }}>
      <svg aria-hidden className="absolute h-0 w-0">
        <pattern id={id} width="28" height="28" patternUnits="userSpaceOnUse">
          <g transform="scale(2.8)">
            <Threads name={name} cloth={cloth} />
          </g>
        </pattern>
      </svg>
      {/* The ribs of the cloth. */}
      <div aria-hidden className="absolute inset-0 bg-[repeating-linear-gradient(0deg,rgb(255_255_255/0.045)_0_1px,transparent_1px_3px)]" />
      {band}
      <div className="relative flex min-h-32 flex-col items-center justify-center gap-1 px-6 py-6 text-center">
        <p className={cn("wide text-[1.75rem] leading-[1.35] font-semibold text-balance break-words", !written && "opacity-60")}>{written || placeholder}</p>
        <p className="min-h-5 text-sm opacity-85">{city?.trim()}</p>
      </div>
      {band}
    </div>
  );
}
