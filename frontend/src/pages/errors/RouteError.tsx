import { AlertOctagon } from "lucide-react";
import { useRouteError } from "react-router-dom";

import { Button } from "@/components/ui/Button";

/** Route-level error boundary (spec section 48) -- never a stack trace
 * on screen, just a professional message and a way to recover. */
export function RouteError() {
  const error = useRouteError();
  if (import.meta.env.DEV) console.error(error);

  return (
    <div className="flex h-screen flex-col items-center justify-center gap-3 bg-slate-50 text-center">
      <div className="flex h-14 w-14 items-center justify-center rounded-full bg-danger-50">
        <AlertOctagon className="h-7 w-7 text-danger-500" />
      </div>
      <h1 className="text-lg font-semibold text-slate-900">Something went wrong</h1>
      <p className="max-w-sm text-sm text-slate-500">
        An unexpected error occurred. Please try again -- if this keeps happening, contact support.
      </p>
      <Button onClick={() => window.location.assign("/app/dashboard")}>Return to dashboard</Button>
    </div>
  );
}
