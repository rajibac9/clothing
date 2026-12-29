import type { BadgeStatus } from "@/components/ui/Badge";

/**
 * What a status means to the person reading it, for every module: done, needs
 * somebody, on its way, went wrong, or nothing to do. A new status goes into
 * one of these, never into a colour of its own.
 */
const MEANS: Record<BadgeStatus, string[]> = {
  success: ["active", "completed", "paid", "received", "fulfilled", "synced", "success", "succeeded", "posted", "generated"],
  warning: ["pending", "pending_approval", "submitted", "awaiting_payment", "partially_paid", "suspended", "warning", "on_leave", "trial"],
  info: ["approved", "processing", "in_transit", "confirmed", "ordered", "sent", "open", "partially_fulfilled", "partially_received", "partially_refunded", "in_progress", "scheduled", "info"],
  danger: ["cancelled", "rejected", "failed", "overdue", "critical", "error", "terminated", "blocked"],
  neutral: [],
};
const VARIANTS = new Map(Object.entries(MEANS).flatMap(([variant, statuses]) => statuses.map((s) => [s, variant as BadgeStatus])));

export function statusVariant(status: string | null | undefined): BadgeStatus {
  return VARIANTS.get(status?.toLowerCase() ?? "") ?? "neutral";
}

/** "partially_fulfilled" -> "Partially fulfilled" */
export function statusLabel(status: string | null | undefined): string {
  if (!status) return "-";
  const words = status.replace(/_/g, " ").toLowerCase();
  return words[0].toUpperCase() + words.slice(1);
}
