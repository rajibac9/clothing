import type { ReactNode } from "react";
import { AlertTriangle, CheckCircle2, Info, XCircle } from "lucide-react";

import { cn } from "@/utils/cn";

type AlertVariant = "success" | "warning" | "danger" | "info";

const STYLES: Record<AlertVariant, { classes: string; icon: typeof Info }> = {
  success: { classes: "bg-success-50 text-success-700 border-success-500/20", icon: CheckCircle2 },
  warning: { classes: "bg-warning-50 text-warning-700 border-warning-500/20", icon: AlertTriangle },
  danger: { classes: "bg-danger-50 text-danger-700 border-danger-500/20", icon: XCircle },
  info: { classes: "bg-info-50 text-info-700 border-info-500/20", icon: Info },
};

export function Alert({ variant = "info", title, children }: { variant?: AlertVariant; title?: string; children: ReactNode }) {
  const { classes, icon: Icon } = STYLES[variant];
  return (
    <div role="alert" className={cn("flex gap-3 rounded-xl border px-4 py-3 text-sm", classes)}>
      <Icon className="mt-0.5 h-4 w-4 shrink-0" />
      <div>
        {title && <p className="font-semibold">{title}</p>}
        <div className="text-sm opacity-90">{children}</div>
      </div>
    </div>
  );
}
