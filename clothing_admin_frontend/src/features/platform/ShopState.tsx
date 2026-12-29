import { Badge, type BadgeStatus } from "@/components/ui/Badge";
import type { ShopStatus } from "@/types/platform";

export const SHOP_STATES: Record<ShopStatus, { label: string; look: BadgeStatus }> = {
  trial: { label: "Trial", look: "info" },
  active: { label: "Active", look: "success" },
  suspended: { label: "Paused", look: "warning" },
  inactive: { label: "Closed", look: "neutral" },
};

export function ShopState({ status }: { status: ShopStatus }) {
  const { label, look } = SHOP_STATES[status];
  return <Badge status={look}>{label}</Badge>;
}
