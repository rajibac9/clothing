import { useQuery } from "@tanstack/react-query";
import { useState } from "react";

import { branchesApi, warehousesApi } from "@/api/services/org";
import { brandsApi, categoriesApi } from "@/api/services/products";
import { Select } from "@/components/ui/Field";

const everything = { page_size: 100 };

/** Branch, warehouse, category and brand. A shop with one branch isn't asked which. */
export function useReportFilters() {
  const [chosen, setChosen] = useState<Record<string, string>>({});
  const branches = useQuery({ queryKey: ["branches", "options"], queryFn: () => branchesApi.list(everything) });
  const warehouses = useQuery({ queryKey: ["warehouses", "options"], queryFn: () => warehousesApi.list(everything) });
  const categories = useQuery({ queryKey: ["categories", "options"], queryFn: () => categoriesApi.list(everything) });
  const brands = useQuery({ queryKey: ["brands", "options"], queryFn: () => brandsApi.list(everything) });

  const lists = [
    { key: "branch", label: "Branch", every: "All branches", rows: branches.data?.results },
    { key: "warehouse", label: "Warehouse", every: "All warehouses", rows: warehouses.data?.results },
    { key: "category", label: "Category", every: "All categories", rows: categories.data?.results },
    { key: "brand", label: "Brand", every: "All brands", rows: brands.data?.results },
  ];

  const params = Object.fromEntries(Object.entries(chosen).filter(([, v]) => v));
  const fields = lists
    .filter((l) => (l.rows ?? []).length > 1)
    .map((l) => (
      <Select
        key={l.key}
        label={l.label}
        placeholder={l.every}
        value={chosen[l.key] ?? ""}
        onChange={(e) => setChosen((c) => ({ ...c, [l.key]: e.target.value }))}
        options={(l.rows ?? []).map((r) => ({ value: r.id, label: r.name }))}
      />
    ));
  return { params, fields };
}
