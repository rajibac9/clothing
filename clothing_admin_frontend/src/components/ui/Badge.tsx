import type { ReactNode } from "react";

import { cn } from "@/utils/cn";

export type BadgeStatus = "success" | "warning" | "danger" | "info" | "neutral";

const STATUS_CLASSES: Record<BadgeStatus, string> = {
  success: "bg-success-50 text-success-600 ring-success-500/20",
  warning: "bg-warning-50 text-warning-600 ring-warning-500/20",
  danger: "bg-danger-50 text-danger-600 ring-danger-500/20",
  info: "bg-info-50 text-info-600 ring-info-500/20",
  neutral: "bg-slate-100 text-slate-600 ring-slate-500/10",
};

/** Semantic status styling only (spec section 55) -- every list/detail
 * page maps its own domain statuses to one of these five, never a bespoke
 * color per page. See utils/statusVariant.ts for the common mappings. */
export function Badge({ status = "neutral", children }: { status?: BadgeStatus; children: ReactNode }) {
  return (
    <span
      className={cn(
        "inline-flex items-center gap-1 rounded-full px-2 py-0.5 text-xs font-medium ring-1 ring-inset",
        STATUS_CLASSES[status],
      )}
    >
      {children}
    </span>
  );
}
