# Frontend Testing (Phase 26)

Vitest + `@testing-library/react` + `jsdom`. `npm test` (`vitest run`)
from `frontend/`.

## What's covered so far

- `utils/statusVariant.test.ts` — the status→badge-color mapping,
  case-insensitivity, and the safe fallback for an unrecognized status.
- `utils/format.test.ts` — currency/number/date formatting, including
  the graceful fallback for a non-numeric or missing value (never
  throws and blanks the page).
- `utils/apiError.test.ts` — that the backend's own message is
  preferred over a generic fallback, that a non-`ApiError` never crashes
  the handler, and that field-error flattening for `react-hook-form`
  works.
- `permissions/Can.test.tsx` — the actual security-relevant property of
  `<Can>`: it renders on a matching permission, renders nothing (or an
  explicit fallback) otherwise, supports the `code: string[]` "any of"
  form, and — the one that matters most — **never grants access for an
  unrecognized permission code** (fails closed).

21 tests, all passing (`vitest run`), verified as part of this phase's
own build check alongside `tsc -b`, `vite build`, and `oxlint`.

## What is intentionally NOT covered yet

Route protection, the full auth flow, and every feature module's own
list/form behavior are not exercised by automated tests in this pass —
they were instead verified live against the real running backend (see
`API_INTEGRATION.md`'s "Bugs found" section, which is exactly the kind
of contract mismatch a mocked test would never have caught). Automated
coverage of routing/permission-gated pages and the E2E workflow spec
sections 79-82 ask for is the natural next increment, once a decision is
made about a test-backend fixture strategy (a real Django test server vs.
mocked responses) — deliberately not guessed at here rather than
building a shallow, false-confidence mock suite.

## Critical security test that matters more than any frontend test

Spec section 79 says it directly: "User A cannot access Tenant B UI
data" is far less important than "an API request from User A to Tenant B
is rejected by the backend" — and that property is already covered,
extensively, by the backend's own test suite (every phase's tenant-
isolation tests, 1700+ passing as of Phase 24). This frontend adds
convenience and UX, never a new place authorization could be bypassed.
