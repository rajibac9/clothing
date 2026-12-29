import { useQuery } from "@tanstack/react-query";
import { CheckCircle2, Circle } from "lucide-react";
import { Link } from "react-router-dom";

import { settingsApi } from "@/api/services/settings";
import { Card, CardBody, CardHeader } from "@/components/ui/Card";
import { Alert } from "@/components/ui/Alert";
import { Skeleton } from "@/components/ui/Skeleton";
import { cn } from "@/utils/cn";
import { statusLabel } from "@/utils/statusVariant";

const LABELS: Record<string, string> = {
  business_information: "Business details",
  currency: "Currency",
  tax: "Tax",
  branch: "A branch",
  warehouse: "A warehouse",
  payment_method: "A way to be paid",
  pos: "Point of sale",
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
  const { data, isLoading } = useQuery({ queryKey: ["settings", "onboarding"], queryFn: settingsApi.onboarding.get });

  return (
    <div className="flex flex-col gap-4">
      <Card>
        <CardHeader title="Setup Checklist" description="What the shop needs before bills, stock and reports are right." />
        <CardBody>
          {isLoading ? (
            <Skeleton className="h-40" />
          ) : data ? (
            <>
              {data.setup_complete && (
                <div className="mb-3">
                  <Alert variant="success">Your business setup is complete.</Alert>
                </div>
              )}
              <ul className="flex flex-col divide-y divide-slate-100">
                {Object.entries(data.items).map(([key, item]) => (
                  <li key={key} className="flex items-center gap-3 py-2">
                    {item.complete ? (
                      <CheckCircle2 className="h-5 w-5 shrink-0 text-success-500" />
                    ) : (
                      <Circle className="h-5 w-5 shrink-0 text-slate-300" />
                    )}
                    <Link to={PAGES[key] ?? "/app/settings"} className={cn("text-sm hover:underline", item.complete ? "text-slate-500" : "font-medium text-brand-600")}>
                      {LABELS[key] ?? statusLabel(key)}
                      <span className="sr-only">{item.complete ? ", done" : ", not done"}</span>
                    </Link>
                    {!item.required && <span className="ml-auto text-xs text-slate-400">Optional</span>}
                  </li>
                ))}
              </ul>
            </>
          ) : null}
        </CardBody>
      </Card>
    </div>
  );
}
