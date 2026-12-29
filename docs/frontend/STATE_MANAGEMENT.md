# State Management (Phase 26)

Three kinds of state, each with its own deliberately separate home —
never mixed into one global store.

## 1. Server state — TanStack Query

Every read from the backend is a `useQuery`; every write is a
`useMutation`. `QueryClient` (`src/app/providers/QueryProvider.tsx`)
disables retry for `401/403/404/422` (retrying those three times just
repeats the same rejection) and retries other failures twice.
`onSuccess` handlers invalidate the relevant query key(s) — e.g. saving
a product invalidates `["products"]`, saving business settings
invalidates `["settings", "business"]` and refreshes `TenantProvider`
if currency changed. No manual cache-poking beyond
`invalidateQueries`/targeted `setQueryData` (used once, deliberately, in
the settings-section hook to seed the draft from a save response
without an extra round trip).

## 2. Auth/tenant/permission context — React Context

- `AuthContext` — the authenticated user + session status.
- `TenantProvider` — the active tenant, its role/permissions, the
  business's branches. The business switcher reads from it. A branch is a
  filter on the pages that have one, not a setting of the whole app.

Both are plain `createContext` + a provider component, not a state
library — there's exactly one of each per app, and neither needs
selectors, middleware, or time-travel debugging.

## 3. Local UI state — plain `useState`

Form drafts, modal open/closed, selected table rows, sidebar collapsed —
ordinary component state. `src/hooks/useListState.ts` is the one shared
hook for a list page's search/sort/page state, and
`src/features/settings/useSettingsSection.ts` is the one shared
get-then-edit-then-save lifecycle every settings panel reuses.

## What was deliberately NOT added

No Redux/Zustand/Jotai — server state (the overwhelming majority of this
app's state) belongs in TanStack Query, and the small amount of
genuinely global client state (auth, tenant) fits two Context providers
without needing a dedicated library.
