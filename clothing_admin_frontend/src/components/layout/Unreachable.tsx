import { CloudOff } from "lucide-react";

import { Button } from "@/components/ui/Button";
import { EmptyState } from "@/components/ui/EmptyState";

/** The server can't be asked. Not the login page: nobody was logged out. */
export function Unreachable({ onRetry }: { onRetry: () => void }) {
  return (
    <div className="flex min-h-full items-center justify-center">
      <EmptyState
        icon={CloudOff}
        title="Can't reach the server"
        description="You are still signed in. Check the internet, then try again."
        action={<Button onClick={onRetry}>Try again</Button>}
      />
    </div>
  );
}
