import { RouterProvider } from "react-router-dom";

import { RootErrorBoundary } from "@/app/RootErrorBoundary";
import { TenantProvider } from "@/app/providers/TenantProvider";
import { QueryProvider } from "@/app/providers/QueryProvider";
import { router } from "@/app/router";
import { AuthProvider } from "@/auth/AuthContext";
import { ToastProvider } from "@/components/ui/ToastProvider";

/**
 * Provider order (outer to inner): QueryProvider must wrap everything
 * that calls useQuery/useMutation (AuthProvider doesn't, but
 * TenantProvider does); ToastProvider must wrap AuthProvider/
 * TenantProvider since their mutations surface errors via useToast;
 * TenantProvider itself reads useAuth's status, so it nests inside
 * AuthProvider. RouterProvider is innermost -- every route element can
 * then reach all four via their hooks.
 */
export function App() {
  return (
    <RootErrorBoundary>
      <QueryProvider>
        <ToastProvider>
          <AuthProvider>
            <TenantProvider>
              <RouterProvider router={router} />
            </TenantProvider>
          </AuthProvider>
        </ToastProvider>
      </QueryProvider>
    </RootErrorBoundary>
  );
}
