import { Loader2, Lock, SearchX } from "lucide-react";

import { EmptyState } from "@/components/ui/EmptyState";
import { useQueryTrouble } from "@/hooks/useQueryTrouble";

/** While a page waits for what it is about. If that will not come, it says why. */
export function FullPageSpinner() {
  const { failed, waiting } = useQueryTrouble();
  if (failed.length && !waiting) {
    if (failed.includes(404)) return <EmptyState icon={SearchX} title="We can't find this" description="It may have been deleted, or the link is wrong." />;
    if (failed.every((status) => status === 403)) return <EmptyState icon={Lock} title="You can't open this" description="Ask the owner of the shop to give you access." />;
    return null; // LoadTrouble, above the page, says so
  }
  return (
    <div role="status" aria-label="Loading" className="flex min-h-[60vh] w-full items-center justify-center">
      <Loader2 className="h-6 w-6 animate-spin text-slate-400" />
    </div>
  );
}
