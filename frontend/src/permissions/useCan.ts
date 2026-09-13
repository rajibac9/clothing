import { useCallback } from "react";

import { useTenant } from "@/app/providers/TenantProvider";

/**
 * `can("products.product.create")` -- reads the permission codes the
 * backend itself computed for this user+tenant (TenantProvider's own
 * bootstrap call), never a locally-guessed rule. Used to hide menu
 * items, disable buttons, and gate routes.
 *
 * This is UX polish only (Phase 26 spec section 50/71): every mutating
 * endpoint re-checks the same permission server-side regardless of what
 * this returns, so a stale or tampered frontend state can at worst show
 * a button that then gets a 403 back -- never a bypass.
 */
export function useCan() {
  const { permissions } = useTenant();
  const can = useCallback((code: string) => permissions.includes(code), [permissions]);
  const canAny = useCallback((codes: string[]) => codes.some((c) => permissions.includes(c)), [permissions]);
  return { can, canAny, permissions };
}
