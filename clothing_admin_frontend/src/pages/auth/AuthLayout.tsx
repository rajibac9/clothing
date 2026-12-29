import { useEffect, type ReactNode } from "react";

/** Every page before the shop: the form, and beside it on a wide screen a panel
 * of woven diamonds, the pattern of Dhaka cloth. */
export function AuthLayout({ title, description, children, footer }: { title: string; description?: ReactNode; children?: ReactNode; footer?: ReactNode }) {
  useEffect(() => {
    document.title = `${title} | ERPFORNEPAL`;
  }, [title]);

  return (
    <div className="grid min-h-dvh lg:grid-cols-[minmax(28rem,1fr)_1.2fr]">
      <main className="flex flex-col bg-surface px-6 py-8 sm:px-12">
        <p className="text-sm font-semibold text-slate-900">ERPFORNEPAL</p>
        <div className="m-auto w-full max-w-sm py-10">
          <h1 className="text-2xl font-semibold tracking-tight text-slate-900">{title}</h1>
          {description && <p className="mt-1.5 text-sm text-slate-500">{description}</p>}
          <div className="mt-7">{children}</div>
          {footer && <div className="mt-6 text-sm text-slate-500">{footer}</div>}
        </div>
      </main>
      <Weave />
    </div>
  );
}

function Weave() {
  // One repeat of the cloth, drawn on a 12 x 12 loom. Each row lists its threads.
  const threads = ["5,6", "4,7", "3,5,6,8", "2,4,7,9", "1,3,8,10", "0,2,5,6,9,11", "0,2,5,6,9,11", "1,3,8,10", "2,4,7,9", "3,5,6,8", "4,7", "5,6"];
  return (
    <div aria-hidden className="hidden bg-[#182750] lg:block">
      <svg className="h-full w-full">
        <defs>
          <pattern id="weave" width="96" height="96" patternUnits="userSpaceOnUse" patternTransform="scale(1.5)">
            {threads.flatMap((row, y) => row.split(",").map((x) => <rect key={`${x}-${y}`} x={Number(x) * 8 + 0.5} y={y * 8 + 0.5} width="7" height="7" fill={(x === "5" || x === "6") && (y === 5 || y === 6) ? "#c9503f" : "#263a74"} />))}
          </pattern>
        </defs>
        <rect width="100%" height="100%" fill="url(#weave)" />
      </svg>
    </div>
  );
}
