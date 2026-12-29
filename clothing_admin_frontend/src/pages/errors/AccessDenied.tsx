import { Lock } from "lucide-react";
import { Link } from "react-router-dom";

import { EmptyState } from "@/components/ui/EmptyState";

export function AccessDenied() {
  return (
    <div className="flex h-full min-h-96 flex-col justify-center">
      <EmptyState
        alone
        icon={Lock}
        title="This page isn't open to you"
        description="The owner of the shop decides who sees what. Ask them if you need it."
        action={
          <Link to="/app/dashboard" className="text-sm font-medium text-brand-600 hover:underline">
            Go to the dashboard
          </Link>
        }
      />
    </div>
  );
}
