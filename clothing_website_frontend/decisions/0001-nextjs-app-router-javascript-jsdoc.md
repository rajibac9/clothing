# 0001: Next.js App Router, JavaScript + JSDoc

- Status: Accepted
- Date: 2026-12-20
- Deciders: founder (via master prompt §4.6), engineering

## Context
The law requires JavaScript with JSDoc, not TypeScript (spec §1.3.6, master
prompt §4.6). The admin frontend (`clothing/clothing_admin_frontend`) is
TypeScript + Vite and stays that way; it is a separate app. The storefront
needs server rendering for LCP and SEO, per-host data, ISR with tags, and a
persistent client canvas across route changes. All of that is first-class in
the Next.js App Router.

## Decision
Next.js App Router, React Server Components for data, client components only
where interaction needs them. All source is `.js` / `.jsx` with JSDoc types,
type-checked by `tsc --noEmit --checkJs` via `jsconfig.json`. Exact versions
are chosen and pinned after live verification (`research/deps/`).

## Consequences
- Types without a TS build step. JSDoc is mandatory on every exported function.
- File conventions that vary by Next major (async `headers()`, the
  `middleware` → `proxy` naming) are checked against the pinned version, not the specs' snippets.
- The specs' code samples are starting points, not copy-paste.

## Evidence / verification
Version and peer compatibility recorded in `research/deps/next.md`, `react.md` in Phase 0.
