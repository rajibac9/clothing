import { Check } from "lucide-react";
import type { ReactNode } from "react";

import { Card } from "@/components/ui/Card";
import type { ShopDetail } from "@/types/platform";
import { cn } from "@/utils/cn";

import { useOpenShop } from "./openShop";
import { readiness } from "./readiness";

/** What a shop still misses before it can sell. Gone once it has everything. */
export function GettingReady({ shop }: { shop: ShopDetail }) {
  const open = useOpenShop();
  const steps = readiness(shop);
  const done = steps.filter((s) => s.done).length;
  if (done === steps.length) return null;

  const ways: Record<string, ReactNode> = {
    products: <Way onClick={() => open(shop.id, "/app/products/new")}>Open the shop and add one</Way>,
    website: <Way onClick={() => open(shop.id, "/app/ecommerce/stores")}>Open the shop and connect it</Way>,
  };
  const next = steps.find((s) => !s.done);

  return (
    <Card>
      <section aria-labelledby="getting-ready">
        <div className="flex items-baseline justify-between gap-4 px-4 pt-4 sm:px-5">
          <h2 id="getting-ready" className="text-base font-semibold text-slate-900">
            Before it can sell
          </h2>
          <p className="text-[13px] text-slate-500">
            {done} of {steps.length} done
          </p>
        </div>
        <ol className="grid gap-x-4 gap-y-5 p-4 sm:grid-cols-2 sm:p-5 xl:grid-cols-4">
          {steps.map((step) => (
            <li key={step.key}>
              <div aria-hidden className={cn("mb-3 h-1 rounded-full", step.done ? "bg-success-500" : step === next ? "bg-brand-500" : "bg-slate-200")} />
              <p className={cn("flex items-center gap-1.5 text-sm font-semibold", step.done ? "text-slate-500" : "text-slate-900")}>
                {step.done && <Check aria-label="Done" className="h-4 w-4 shrink-0 text-success-600" strokeWidth={2.5} />}
                {step.title}
              </p>
              <p className="mt-0.5 text-[13px] leading-snug text-slate-500">{step.note}</p>
              {!step.done && ways[step.key]}
            </li>
          ))}
        </ol>
      </section>
    </Card>
  );
}

function Way({ children, onClick }: { children: ReactNode; onClick: () => void }) {
  return (
    <button type="button" onClick={onClick} className="mt-1.5 text-[13px] font-semibold text-brand-600 hover:underline">
      {children}
    </button>
  );
}
