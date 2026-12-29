import { useQuery } from "@tanstack/react-query";
import { CheckCircle2, ChevronRight, Circle } from "lucide-react";
import { Link } from "react-router-dom";

import { settingsApi } from "@/api/services/settings";
import { Card } from "@/components/ui/Card";
import { Skeleton } from "@/components/ui/Skeleton";
import { cn } from "@/utils/cn";
import { statusLabel } from "@/utils/statusVariant";

const LABELS: Record<string, string> = {
  business_information: "Business details",
  currency: "Currency",
  tax: "VAT",
  branch: "A branch",
  warehouse: "A warehouse",
  payment_method: "A way to be paid",
  pos: "The counter",
  invoice_settings: "Bills and invoices",
};

const PAGES: Record<string, string> = {
  business_information: "/app/settings/business",
  currency: "/app/settings/business",
  tax: "/app/settings/tax",
  branch: "/app/settings/branches",
  warehouse: "/app/inventory/warehouses",
  payment_method: "/app/payments?tab=methods",
  pos: "/app/settings/pos",
  invoice_settings: "/app/settings/documents",
};

export function SettingsOverviewPage() {
  const { data } = useQuery({ queryKey: ["settings", "onboarding"], queryFn: settingsApi.onboarding.get });

  if (!data) return <Card className="p-5"><Skeleton className="h-64" /></Card>;
  const items = Object.entries(data.items);
  const done = items.filter(([, item]) => item.complete).length;
  // What is still missing comes first, and what cannot be missed before the rest.
  const order = ([, item]: (typeof items)[number]) => (item.complete ? 2 : item.required ? 0 : 1);

  return (
    <Card>
      <div className="px-4 pt-5 pb-4 sm:px-5">
        <h2 className="wide text-lg font-semibold text-slate-900">{done === items.length ? "Everything is set up" : `${done} of ${items.length} done`}</h2>
        <p className="mt-0.5 text-[13px] text-slate-500">What the shop needs before bills, stock and reports are right.</p>
        <div role="progressbar" aria-label="Setup" aria-valuenow={done} aria-valuemin={0} aria-valuemax={items.length} className="mt-4 h-1.5 overflow-hidden rounded-full bg-slate-200">
          <div className="h-full rounded-full bg-success-500 transition-[width]" style={{ width: `${(done / Math.max(items.length, 1)) * 100}%` }} />
        </div>
      </div>
      <ul className="divide-y divide-slate-100 border-t border-slate-100">
        {items
          .sort((a, b) => order(a) - order(b))
          .map(([key, item]) => (
            <li key={key}>
              <Link to={PAGES[key] ?? "/app/settings"} className="flex items-center gap-3 px-4 py-3 transition-colors hover:bg-slate-50 sm:px-5">
                {item.complete ? <CheckCircle2 aria-hidden className="h-5 w-5 shrink-0 text-success-500" /> : <Circle aria-hidden className="h-5 w-5 shrink-0 text-slate-300" />}
                <span className={cn("flex-1 text-sm", item.complete ? "text-slate-500" : "font-medium text-slate-900")}>
                  {LABELS[key] ?? statusLabel(key)}
                  <span className="sr-only">{item.complete ? ", done" : ", not done"}</span>
                </span>
                {!item.required && !item.complete && <span className="text-[13px] text-slate-500">You can skip this</span>}
                <ChevronRight aria-hidden className="h-4 w-4 text-slate-400" />
              </Link>
            </li>
          ))}
      </ul>
    </Card>
  );
}
