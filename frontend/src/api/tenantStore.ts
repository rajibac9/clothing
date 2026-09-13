/**
 * The currently-selected tenant/branch, mirrored here (outside React) so
 * the plain axios interceptor in client.ts can read it without a hook.
 * The React-facing source of truth is still TenantContext -- this is
 * just the same value, kept in sync by TenantProvider, so a module that
 * isn't a component (the API client) can see it too.
 *
 * Branch is a UI-only filter (spec section 10). There is no global
 * `X-Branch-ID` header -- the backend's own branch-scoped endpoints each
 * accept branch as an explicit `?branch=<id>` query param (see
 * apps.settings.views's POS/Document settings, apps.reports's branch
 * filters), resolved and validated server-side per request. This store
 * just holds the currently-selected branch so feature hooks can read it
 * when building those query params; setting it can never itself grant
 * visibility the backend wouldn't otherwise allow (Development Rule:
 * never trust client-supplied ids -- the backend re-validates every one).
 */
let currentTenantId: string | null = null;
let currentBranchId: string | null = null;

export function getCurrentTenantId(): string | null {
  return currentTenantId;
}

export function setCurrentTenantId(id: string | null): void {
  currentTenantId = id;
}

export function getCurrentBranchId(): string | null {
  return currentBranchId;
}

export function setCurrentBranchId(id: string | null): void {
  currentBranchId = id;
}
