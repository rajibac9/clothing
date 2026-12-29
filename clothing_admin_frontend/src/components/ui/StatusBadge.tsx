import { statusLabel, statusVariant } from "@/utils/statusVariant";

import { Badge } from "./Badge";

/** A status as the backend names it ("partially_fulfilled"), in words and in its colour. */
export function StatusBadge({ value }: { value: string | null | undefined }) {
  return <Badge status={statusVariant(value)}>{statusLabel(value)}</Badge>;
}
