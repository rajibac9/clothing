import type { ReactNode } from "react";

import { useTenant } from "@/app/providers/TenantProvider";
import { useCan } from "@/permissions/useCan";
import { AccessDenied } from "@/pages/errors/AccessDenied";
import { FullPageSpinner } from "@/components/layout/FullPageSpinner";

/**
 * Route-level permission gate (spec section 51): shows a real 403 page,
 * never a silent redirect that would leave the user wondering what
 * happened. This is UX-only, same as every other frontend permission
 * check -- the underlying API still enforces this independently.
 */
export function RequirePermission({ code, children }: { code: string | string[]; children: ReactNode }) {
  const { status } = useTenant();
  const { can, canAny } = useCan();

  if (status === "loading") return <FullPageSpinner />;

  const allowed = Array.isArray(code) ? canAny(code) : can(code);
  if (!allowed) return <AccessDenied />;
  return <>{children}</>;
}
