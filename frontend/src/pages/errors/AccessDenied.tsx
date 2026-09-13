import { ShieldAlert } from "lucide-react";
import { Link } from "react-router-dom";

import { Button } from "@/components/ui/Button";

export function AccessDenied() {
  return (
    <div className="flex h-full min-h-96 flex-col items-center justify-center gap-3 text-center">
      <div className="flex h-14 w-14 items-center justify-center rounded-full bg-danger-50">
        <ShieldAlert className="h-7 w-7 text-danger-500" />
      </div>
      <h1 className="text-lg font-semibold text-slate-900">403 — Access Denied</h1>
      <p className="max-w-sm text-sm text-slate-500">
        You do not have permission to view this page. If you think this is a mistake, contact your business owner.
      </p>
      <Button onClick={() => window.history.back()} variant="outline">
        Go back
      </Button>
      <Link to="/app/dashboard" className="text-sm font-medium text-brand-600 hover:underline">
        Return to dashboard
      </Link>
    </div>
  );
}
