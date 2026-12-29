import type { ReactNode } from "react";
import { Navigate, useLocation } from "react-router-dom";

import { useAuth } from "@/auth/AuthContext";
import { FullPageSpinner } from "@/components/layout/FullPageSpinner";
import { Unreachable } from "@/components/layout/Unreachable";

/** Route protection (spec section 51): unauthenticated -> /login,
 * remembering where the user was headed so login can return them there. */
export function ProtectedRoute({ children }: { children: ReactNode }) {
  const { status, retry } = useAuth();
  const location = useLocation();

  if (status === "loading") return <FullPageSpinner />;
  if (status === "unreachable") return <Unreachable onRetry={retry} />;
  if (status === "unauthenticated") return <Navigate to="/login" state={{ from: location }} replace />;
  return <>{children}</>;
}
