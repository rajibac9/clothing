import { statusLabel, statusVariant } from "@/utils/statusVariant";

import { Badge } from "./Badge";

/** A status as the backend names it ("partially_fulfilled"), in words and in its colour. */
export function StatusBadge({ value }: { value: string | null | undefined }) {
  // As it should be: said quietly, so that the row that is not stands out.
  if (value === "active")
    return (
      <span className="inline-flex items-center gap-1.5 text-[13px] text-slate-600">
        <span aria-hidden className="h-1.5 w-1.5 rounded-full bg-success-500" />
        Active
      </span>
    );
  return <Badge status={statusVariant(value)}>{statusLabel(value)}</Badge>;
}
