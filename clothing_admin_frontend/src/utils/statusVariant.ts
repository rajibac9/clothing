import type { BadgeStatus } from "@/components/ui/Badge";

/**
 * Common lifecycle-status -> badge-color mapping (spec section 55) shared
 * across modules whose backend statuses rhyme with these (orders,
 * transfers, purchase orders, ...). A module with genuinely different
 * statuses maps its own, but should reuse these buckets rather than a
 * new color.
 */
const MAP: Record<string, BadgeStatus> = {
  draft: "neutral",
  pending: "warning",
  pending_approval: "warning",
  awaiting_payment: "warning",
  approved: "info",
  processing: "info",
  in_transit: "info",
  confirmed: "info",
  active: "success",
  completed: "success",
  paid: "success",
  received: "success",
  fulfilled: "success",
  synced: "success",
  cancelled: "danger",
  rejected: "danger",
  failed: "danger",
  overdue: "danger",
  never_synced: "neutral",
  inactive: "neutral",
  archived: "neutral",
};

export function statusVariant(status: string | null | undefined): BadgeStatus {
  if (!status) return "neutral";
  return MAP[status.toLowerCase()] ?? "neutral";
}

export function statusLabel(status: string | null | undefined): string {
  if (!status) return "-";
  return status
    .split("_")
    .map((w) => w[0]?.toUpperCase() + w.slice(1))
    .join(" ");
}
