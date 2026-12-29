import type { ReactNode } from "react";

import { cn } from "@/utils/cn";

export type BadgeStatus = "success" | "warning" | "danger" | "info" | "neutral";

const STATUS_CLASSES: Record<BadgeStatus, string> = {
  success: "bg-success-50 text-success-700 ring-success-200",
  warning: "bg-warning-50 text-warning-700 ring-warning-200",
  danger: "bg-danger-50 text-danger-700 ring-danger-200",
  info: "bg-info-50 text-info-700 ring-info-200",
  neutral: "bg-slate-100 text-slate-600 ring-slate-200",
};

/** Semantic status styling only (spec section 55) -- every list/detail
 * page maps its own domain statuses to one of these five, never a bespoke
 * color per page. See utils/statusVariant.ts for the common mappings. */
export function Badge({ status = "neutral", children }: { status?: BadgeStatus; children: ReactNode }) {
  return (
    <span className={cn("inline-block whitespace-nowrap rounded-md px-2 py-0.5 text-xs font-medium ring-1 ring-inset", STATUS_CLASSES[status])}>{children}</span>
  );
}
