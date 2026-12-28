# next (+ react, react-dom)

- Checked on: 2026-12-20 (by Claude, M0)
- Latest stable: next 16.5.3 (released 2026-12-17); react / react-dom 19.3.1 (released 2026-10-14). Source: npm registry (`npm view <pkg> time`)
- Pinned: next 16.5.3, react 19.3.1, react-dom 19.3.1
- Licence: MIT (all three)
- Size: **133.7 KB gzip of JS on a store page with zero client components** (measured by `scripts/budget.mjs` on the M0 build; noModule polyfill excluded, since modern browsers never fetch it). Lands in: pre-3D.
- Peer requirements: next needs react/react-dom `^18.2 || ^19`, node ≥ 20.9. We run node 22.19. Match.
- Breaking changes since the version the specs assume (specs were written against Next 14/15 conventions):
  - `middleware.js` is deprecated and renamed `proxy.js` (export `proxy`). We use `src/proxy.js`.
  - `headers()`, `cookies()` and `params` are async.
  - **Cache Components** (`cacheComponents: true`, `'use cache'`, `cacheTag`, `cacheLife`) is the recommended caching model. With it, `generateStaticParams` must return at least one value, and `dynamicParams` is unavailable.
  - Root layouts may live under a dynamic segment; `next/root-params` reads root params from any server component.
  - `global-not-found.js` (experimental flag `globalNotFound`) is needed when the root layout is under a dynamic segment.
  - The package ships its own docs at `node_modules/next/dist/docs/`; read them before writing Next code (its AGENTS.md says so).
- Maintenance: next last published 2026-12-19, react 2026-12-18. Both are very active.
- Why we need it: ADR 0001 (App Router, server components, per-host caching). Not replaceable by our own code.
- **Risk:** the framework runtime alone uses 89% of the 150 KB pre-3D JS budget, leaving about 16 KB gzip for all our client code before the 3D chunk (cart, plinth controls, scroll engine core). Every client component must justify itself, and the budget gate runs on every build.
- Decision: **adopt**
