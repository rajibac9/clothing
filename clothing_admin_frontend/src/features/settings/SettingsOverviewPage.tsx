import { useQuery } from "@tanstack/react-query";
import { CheckCircle2, Circle } from "lucide-react";

import { settingsApi } from "@/api/services/settings";
import { Card, CardBody, CardHeader } from "@/components/ui/Card";
import { Alert } from "@/components/ui/Alert";
import { Skeleton } from "@/components/ui/Skeleton";
import { statusLabel } from "@/utils/statusVariant";

const LABELS: Record<string, string> = {
  business_information: "Business Information",
  currency: "Currency",
  tax: "Tax Settings",
  branch: "At least one Branch",
  warehouse: "At least one Warehouse",
  payment_method: "A Payment Method",
  pos: "POS Settings",
  invoice_settings: "Invoice Settings",
};

export function SettingsOverviewPage() {
  const { data, isLoading } = useQuery({ queryKey: ["settings", "onboarding"], queryFn: settingsApi.onboarding.get });

  return (
    <div className="flex flex-col gap-4">
      <Card>
        <CardHeader title="Setup Checklist" description="Complete these to get the most out of ERPFORNEPAL." />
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
                    <span className={item.complete ? "text-sm text-slate-500 line-through" : "text-sm text-slate-800"}>
                      {LABELS[key] ?? statusLabel(key)}
                    </span>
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
