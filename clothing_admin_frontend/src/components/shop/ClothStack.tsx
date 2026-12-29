import { useId } from "react";

import { cn } from "@/utils/cn";

import { Threads } from "./ShopMark";
import { clothOf } from "./weave";

/** How high each folded cloth lies, and the name its weave comes from. */
const FOLDS = [
  { name: "Palpa", high: 3 },
  { name: "Patan", high: 1.2 },
  { name: "Terhathum", high: 4.2 },
  { name: "Ilam", high: 1.6 },
  { name: "Bhaktapur", high: 3.4 },
  { name: "Mustang", high: 1.2 },
  { name: "Jumla", high: 3 },
];

/** A phone has room for one, and it is a finely woven one. */
const PHONE = "Patan";

/** Folded Dhaka cloth on a shelf: the wall beside the sign-in form. */
export function ClothStack({ className }: { className?: string }) {
  const id = useId();
  return (
    <div aria-hidden className={className}>
      <div className="flex h-full flex-col gap-0.5 bg-[#0c0e13]">
        {FOLDS.map(({ name, high }, i) => {
          const cloth = clothOf(name);
          const size = high > 2 ? 96 : 48;
          return (
            <div key={name} className={cn("relative min-h-0", name !== PHONE && "max-lg:hidden")} style={{ flex: `${high} 0 0`, background: cloth.ground }}>
              <svg className="h-full w-full">
                {/* Centred up and down, so that every fold shows whole diamonds. */}
                <svg y="50%" overflow="visible">
                  <pattern id={`${id}${i}`} width={size} height={size} y={-size / 2} patternUnits="userSpaceOnUse">
                    <g transform={`scale(${size / 10})`}>
                      <Threads name={name} cloth={cloth} />
                    </g>
                  </pattern>
                  <rect y={-size / 2} width="100%" height={size} fill={`url(#${id}${i})`} />
                </svg>
              </svg>
              <div className="absolute inset-0 bg-[repeating-linear-gradient(0deg,rgb(255_255_255/0.05)_0_1px,transparent_1px_3px)]" />
              <div className="absolute inset-0 shadow-[inset_0_10px_14px_-10px_rgb(255_255_255/0.18),inset_0_-14px_18px_-10px_rgb(0_0_0/0.45)]" />
            </div>
          );
        })}
      </div>
    </div>
  );
}
