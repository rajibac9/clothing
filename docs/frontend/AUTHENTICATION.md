# Authentication (Phase 26)

Consumes the Phase 03 auth API exactly as it exists — no new backend
endpoint, no second login mechanism (spec section 8: one login for the
whole application, ERP and e-commerce management alike).

## Token transport (matches the backend's own design)

- **Access token**: returned in the login/refresh JSON body, held in
  memory only (`src/api/tokenStore.ts` — a plain module-level variable,
  never `localStorage`/`sessionStorage`). Gone on tab close or reload.
- **Refresh token**: an HttpOnly cookie the backend sets
  (`apps/accounts/cookies.py`) and the browser attaches automatically;
  JavaScript never reads or stores it. `apiClient` is created with
  `withCredentials: true` so it's actually sent.

This is a deliberate continuation of the backend's own security
reasoning (see that file's docstring), not a frontend invention.

## Session bootstrap

On first load, `AuthProvider` (`src/auth/AuthContext.tsx`) calls
`POST /auth/token/refresh/` once — the cookie either yields a fresh
access token (session silently restored) or 401s (genuinely logged
out). The app never renders protected content before this resolves;
`status` is `"loading"` → `"authenticated"` / `"unauthenticated"`.

## 401 handling

A `401` on any other request triggers one shared refresh (deduplicated
across concurrent requests — see `API_INTEGRATION.md`); if that also
fails, `AuthProvider`'s registered session-expired handler clears state
and `ProtectedRoute` redirects to `/login`.

## Pages

`LoginPage`, `ForgotPasswordPage`, `ResetPasswordPage` — thin forms over
`authApi`. `RegisterPage` was not built as a dedicated screen this pass
(the backend's own Phase 02 report already marks self-service signup as
a platform-level, not tenant-level, operation — see
`docs/settings/`'s own precedent for "don't build a UI for something the
backend deliberately doesn't expose to end users yet").

## Verified live

Login → refresh → `/auth/me/` was exercised against the real dev
backend end to end during this phase (see `API_INTEGRATION.md`'s "Bugs
found" section for what that caught).

## Several tabs

Every tab holds the same refresh cookie, and its token works once. The
tabs take turns (`navigator.locks`, in `api/client.ts`): without that, two
tabs renewing together signed one of them out. Signing out in one tab
closes the others. Only a refusal (400, 401, 403) ends a session; no
internet, a restart or "too many requests" shows "Try again" instead.
