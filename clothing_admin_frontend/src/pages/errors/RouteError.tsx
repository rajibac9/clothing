import { RotateCw, Unplug } from "lucide-react";
import { useRouteError } from "react-router-dom";

import { Button } from "@/components/ui/Button";
import { EmptyState } from "@/components/ui/EmptyState";
import { cn } from "@/utils/cn";

/** A page that broke. Never a stack trace: what is safe, and a way on. `inside` a shell, the menu is still there. */
export function RouteError({ inside }: { inside?: boolean }) {
  const error = useRouteError();
  if (import.meta.env.DEV) console.error(error);

  return (
    <div className={cn("flex flex-col justify-center", inside ? "min-h-96" : "min-h-dvh bg-slate-50")}>
      <EmptyState
        alone
        icon={Unplug}
        title="Something went wrong"
        description="This page couldn't be shown. What you saved is safe."
        action={
          <div className="flex gap-2">
            <Button variant="outline" onClick={() => window.location.assign("/")}>
              Go to the start
            </Button>
            <Button onClick={() => window.location.reload()}>
              <RotateCw className="h-4 w-4" /> Try again
            </Button>
          </div>
        }
      />
    </div>
  );
}
