import { useQuery } from "@tanstack/react-query";

import { brandsApi, categoriesApi, unitsApi } from "@/api/services/products";

/** Small, bounded reference lists (categories/brands/units) for the
 * product form's dropdowns -- page_size capped since these are meant to
 * be a manageable taxonomy, not a searchable catalog of their own. */
export function useProductReferenceOptions() {
  const categories = useQuery({
    queryKey: ["categories", "options"],
    queryFn: () => categoriesApi.list({ page_size: 200, ordering: "name" }),
  });
  const brands = useQuery({
    queryKey: ["brands", "options"],
    queryFn: () => brandsApi.list({ page_size: 200, ordering: "name" }),
  });
  const units = useQuery({
    queryKey: ["units", "options"],
    queryFn: () => unitsApi.list({ page_size: 200, ordering: "name" }),
  });

  return {
    categoryOptions: (categories.data?.results ?? []).map((c) => ({ value: c.id, label: c.name })),
    brandOptions: (brands.data?.results ?? []).map((b) => ({ value: b.id, label: b.name })),
    unitOptions: (units.data?.results ?? []).map((u) => ({ value: u.id, label: `${u.name} (${u.code})` })),
    isLoading: categories.isLoading || brands.isLoading || units.isLoading,
  };
}
