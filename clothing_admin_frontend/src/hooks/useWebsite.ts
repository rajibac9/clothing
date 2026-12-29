import { useQuery } from "@tanstack/react-query";

import { settingsApi } from "@/api/services/settings";
import { PERMISSIONS } from "@/constants/permissions";
import { useCan } from "@/permissions/useCan";

/** The shop's own website, once one is connected and running. */
export function useWebsite() {
  const { can } = useCan();
  const { data: stores } = useQuery({
    queryKey: ["settings", "stores"],
    queryFn: settingsApi.stores.list,
    enabled: can(PERMISSIONS.store.view),
    staleTime: 10 * 60_000,
  });
  return stores?.find((s) => s.is_active);
}
