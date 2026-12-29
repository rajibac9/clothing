import { FileQuestion } from "lucide-react";
import { Link } from "react-router-dom";

export function NotFound() {
  return (
    <div className="flex h-full min-h-96 flex-col items-center justify-center gap-3 text-center">
      <div className="flex h-14 w-14 items-center justify-center rounded-full bg-slate-100">
        <FileQuestion className="h-7 w-7 text-slate-400" />
      </div>
      <h1 className="text-lg font-semibold text-slate-900">404 — Page Not Found</h1>
      <p className="max-w-sm text-sm text-slate-500">We couldn't find the page you were looking for.</p>
      <Link to="/app/dashboard" className="text-sm font-medium text-brand-600 hover:underline">
        Return to dashboard
      </Link>
    </div>
  );
}
