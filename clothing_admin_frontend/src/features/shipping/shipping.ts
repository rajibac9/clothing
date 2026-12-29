import { useQuery } from "@tanstack/react-query";

import { couriersApi } from "@/api/services/shipping";
import type { BadgeStatus } from "@/components/ui/Badge";
import type { CourierCode, ShipmentState } from "@/types/shipping";

export const PARCEL: Record<ShipmentState, { label: string; status: BadgeStatus }> = {
  booking: { label: "Booking…", status: "info" },
  unsure: { label: "Needs a check", status: "warning" },
  booked: { label: "Booked", status: "info" },
  moving: { label: "On the way", status: "info" },
  delivered: { label: "Delivered", status: "success" },
  returned: { label: "Came back", status: "danger" },
  cancelled: { label: "Cancelled", status: "neutral" },
  failed: { label: "Refused", status: "danger" },
};

export const useBranches = (courier: CourierCode, enabled = true) =>
  useQuery({ queryKey: ["courier-branches", courier], queryFn: () => couriersApi.branches(courier), staleTime: 60 * 60_000, enabled });
