import { useQuery } from "@tanstack/react-query";

import { branchesApi } from "@/api/services/org";
import { Select } from "@/components/ui/Field";

/** POSSettings/DocumentSettings are the two scopes with a real
 * business-default-vs-branch-override hierarchy (Phase 24 spec section
 * 62). Selecting "All Branches (default)" reads/writes the business-wide
 * default; selecting a branch reads/writes that branch's own override. */
export function BranchScopeSelector({ value, onChange }: { value: string; onChange: (v: string) => void }) {
  const { data } = useQuery({ queryKey: ["branches", "options"], queryFn: () => branchesApi.list({ page_size: 100 }) });

  return (
    <Select
      label="Applies to"
      value={value}
      onChange={(e) => onChange(e.target.value)}
      options={[
        { value: "", label: "All Branches (default)" },
        ...(data?.results ?? []).map((b) => ({ value: b.id, label: b.name })),
      ]}
    />
  );
}
