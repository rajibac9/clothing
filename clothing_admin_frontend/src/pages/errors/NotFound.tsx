import { SearchX } from "lucide-react";
import { Link } from "react-router-dom";

import { EmptyState } from "@/components/ui/EmptyState";

export function NotFound() {
  return (
    <div className="flex h-full min-h-96 flex-col justify-center">
      <EmptyState
        alone
        icon={SearchX}
        title="This page isn't here"
        description="The address may have changed. Search at the top finds orders, products and customers."
        action={
          <Link to="/app/dashboard" className="text-sm font-medium text-brand-600 hover:underline">
            Go to the dashboard
          </Link>
        }
      />
    </div>
  );
}
