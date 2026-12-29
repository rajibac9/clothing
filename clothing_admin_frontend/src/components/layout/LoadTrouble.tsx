import { RotateCw, WifiOff } from "lucide-react";

import { Button } from "@/components/ui/Button";
import { useQueryTrouble } from "@/hooks/useQueryTrouble";

/** Above every page: part of it is missing, and a way to get it. "Not allowed"
 * and "not found" are answers, so trying again would not help those. */
export function LoadTrouble() {
  const { failed, retry } = useQueryTrouble();
  const again = failed.filter((status) => status !== 403 && status !== 404);
  if (!again.length) return null;

  return (
    <div role="alert" className="mb-4 flex flex-wrap items-center gap-3 rounded-xl border border-warning-500/30 bg-warning-50 px-4 py-2.5 text-sm text-warning-800">
      <WifiOff className="h-4 w-4 shrink-0" />
      <p className="flex-1">
        <span className="font-medium">Part of this page didn&rsquo;t load.</span> {again.every((s) => s === 0) ? "Check the internet." : "The server had a problem."} Nothing was lost.
      </p>
      <Button size="sm" variant="outline" onClick={retry}>
        <RotateCw className="h-3.5 w-3.5" /> Try again
      </Button>
    </div>
  );
}
