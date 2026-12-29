import { RouterProvider } from "react-router-dom";

import { RootErrorBoundary } from "@/app/RootErrorBoundary";
import { QueryProvider } from "@/app/providers/QueryProvider";
import { router } from "@/app/router";
import { AuthProvider } from "@/auth/AuthContext";
import { ToastProvider } from "@/components/ui/ToastProvider";

/**
 * Provider order (outer to inner): QueryProvider must wrap everything
 * that calls useQuery/useMutation; ToastProvider must wrap whatever
 * surfaces errors via useToast; RouterProvider is innermost, so every
 * route element reaches all of them. The open shop (TenantProvider) is
 * not here: it belongs to `/app` alone, see app/router.
 */
export function App() {
  return (
    <RootErrorBoundary>
      <QueryProvider>
        <ToastProvider>
          <AuthProvider>
            <RouterProvider router={router} />
          </AuthProvider>
        </ToastProvider>
      </QueryProvider>
    </RootErrorBoundary>
  );
}
