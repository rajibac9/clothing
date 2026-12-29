import { useId } from "react";

import { Input } from "@/components/ui/Field";
import type { CourierCode } from "@/types/shipping";
import { friendlyErrorMessage } from "@/utils/apiError";
import { useBranches } from "./shipping";

/** Type a few letters and pick: the courier only knows its own spelling. */
export function BranchField({ courier, value, onChange, label, hint }: { courier: CourierCode; value: string; onChange: (v: string) => void; label: string; hint?: string }) {
  const list = useId();
  const { data: branches, error, isLoading } = useBranches(courier);
  const unknown = Boolean(value) && Boolean(branches) && !branches!.some((b) => b.name === value);
  return (
    <>
      <Input
        label={label}
        list={list}
        value={value}
        required
        autoComplete="off"
        placeholder={isLoading ? "Loading their branches…" : "Type a place, then pick it"}
        hint={hint}
        error={error ? friendlyErrorMessage(error) : unknown ? "Pick a branch from the list." : undefined}
        onChange={(e) => {
          const typed = e.target.value;
          onChange(branches?.find((b) => b.name.toLowerCase() === typed.trim().toLowerCase())?.name ?? typed);
        }}
      />
      <datalist id={list}>
        {branches?.map((b) => (
          <option key={b.name} value={b.name}>
            {b.district}
          </option>
        ))}
      </datalist>
    </>
  );
}
