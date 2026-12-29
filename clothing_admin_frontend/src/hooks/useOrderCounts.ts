import { useQueries } from "@tanstack/react-query";

import { onlineOrdersApi } from "@/api/services/website";
import { PERMISSIONS } from "@/constants/permissions";
import { useCan } from "@/permissions/useCan";

const LISTS = ["waiting", "to_send", "to_return"] as const;

/** How many website orders need somebody: to be called, to be sent, or their
 * money sent back. Asked again every minute while the window is open. The keys
 * start with "online-orders", so deciding on an order updates them at once. */
export function useOrderCounts(): Partial<Record<(typeof LISTS)[number], number>> {
  const { can } = useCan();
  const results = useQueries({
    queries: LISTS.map((list) => ({
      queryKey: ["online-orders-count", list],
      queryFn: async () => (await onlineOrdersApi.list({ [list]: "true", page_size: 1 })).count,
      enabled: can(PERMISSIONS.order.view),
      refetchInterval: 60_000,
    })),
  });
  return Object.fromEntries(LISTS.map((list, i) => [list, results[i].data]));
}
