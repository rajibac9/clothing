import type { ReactNode } from "react";

import { useQueryTrouble } from "@/hooks/useQueryTrouble";

import { Skeleton } from "./Skeleton";

/** "No branches yet", said only when the server said so. */
export function NoneYet({ children }: { children: ReactNode }) {
  const { failed, waiting } = useQueryTrouble();
  if (waiting) return <Skeleton className="h-16" />;
  return <p className="py-6 text-center text-sm text-slate-500">{failed.some((s) => s !== 403) ? "This didn't load." : children}</p>;
}
