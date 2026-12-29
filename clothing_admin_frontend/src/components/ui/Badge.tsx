import type { ReactNode } from "react";

import { cn } from "@/utils/cn";

export type BadgeStatus = "success" | "warning" | "danger" | "info" | "neutral";

const STATUS_CLASSES: Record<BadgeStatus, string> = {
  success: "bg-success-50 text-success-700",
  warning: "bg-warning-50 text-warning-700",
  danger: "bg-danger-50 text-danger-700",
  info: "bg-info-50 text-info-700",
  neutral: "bg-slate-100 text-slate-600",
};

/** Semantic status styling only (spec section 55) -- every list/detail
 * page maps its own domain statuses to one of these five, never a bespoke
 * color per page. See utils/statusVariant.ts for the common mappings. */
export function Badge({ status = "neutral", children }: { status?: BadgeStatus; children: ReactNode }) {
  return (
    <span
      className={cn(
        "inline-block whitespace-nowrap rounded px-1.5 py-0.5 text-xs font-medium first-letter:",
        STATUS_CLASSES[status],
      )}
    >
      {children}
    </span>
  );
}
