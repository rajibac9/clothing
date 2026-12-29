import { useQuery } from "@tanstack/react-query";

import { warehousesApi } from "@/api/services/org";

/** The warehouses to choose from, and the one a form starts with. */
export function useWarehouses() {
  const { data } = useQuery({ queryKey: ["warehouses", "options"], queryFn: () => warehousesApi.list({ page_size: 100 }) });
  const list = (data?.results ?? []).filter((w) => w.is_active);
  return {
    options: list.map((w) => ({ value: w.id, label: w.name })),
    first: (list.find((w) => w.is_default) ?? list[0])?.id ?? "",
  };
}
