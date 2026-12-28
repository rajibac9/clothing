# 0010: The store host is a route segment (proxy rewrite + Cache Components)

- Status: Accepted
- Date: 2026-12-20
- Deciders: engineering

## Context
One deployment serves several store domains. The architecture draft had the
proxy set an `x-store-host` header that pages read. In Next 16 that is the
wrong shape:
- `headers()` is async and makes every page dynamic, so no store page could
  be prerendered or served from the full-route cache.
- Cache Components (`'use cache'`, `cacheTag`, `cacheLife`) keys caches by
  arguments and root params, not by request headers.
- `middleware.js` is now `proxy.js`.

Source: `node_modules/next/dist/docs/` (proxy.md, layout.md, next-root-params.md,
generate-static-params.md, not-found.md).

## Decision
- `src/proxy.js` resolves the host (`src/lib/host.js`: lowercase, strip port and
  trailing dot, `www.` → 308 to apex, localhost → `DEV_HOST_OVERRIDE`).
  It then **rewrites every path** to `/<host><path>`, except `_next/`, `api/` and
  `assets/`.
- The root layout is `src/app/[site]/layout.jsx`. Store pages read the host
  from `params.site` (or `next/root-params`). Data functions use `'use cache'`
  and tag `${host}:<tag>`.
- `generateStaticParams` returns the known hosts, so they prerender at build time.
- **Known hosts are checked in the proxy** (`src/lib/sites.js`): the fixture
  hosts, `STORE_HOSTS` in erp mode, or the keys of `STORE_CREDENTIALS_MAP` in
  storefront mode. An unknown host is rewritten to `/`, which matches no route,
  so `global-not-found.jsx` renders a server-side 404.
- Public static files must live under `public/assets/` (the only bypass).
- API route handlers are not rewritten; they resolve the host with `lib/host.js`.

## Consequences
- Store pages are static and CDN-cacheable per host. M0 build output:
  `/kalo-dhaago.test` and `/tana-bana.test` are prerendered (`x-nextjs-cache: HIT`,
  `s-maxage=300`).
- A spoofed or unknown `Host` header never reaches the backend or the render cache.
- Adding a store domain means updating deployment config (env + TLS), never code.
- `robots.txt`, `sitemap.xml` and icons must be per-host routes under `[site]`.
  A file in `public/` at the root would be shadowed by the rewrite.
- `notFound()` from the root layout renders a blank, JS-only error shell. That's
  why unknown hosts are stopped in the proxy. A *known* host whose world fails
  validation still hits that path; M1 must give it a quiet "closed" page instead.

## Evidence / verification
Probed against `next start` on 2026-12-20:

| Request | Result |
|---|---|
| `localhost` (override `kalo-dhaago.test`) | 200, kalo tokens inlined |
| `Host: tana-bana.test` | 200, tana tokens, cover "Asan Tole." |
| `Host: www.tana-bana.test /look?x=1` | 308 → `http://tana-bana.test/look?x=1` |
| `Host: unknown.com.np` (any path) | 404 with a server-rendered body |
| `Host: bad_host` | 400 |
| `Host: kalo-dhaago.test`, path `/tana-bana.test` | 404 |

The last row was a **real cross-store leak** in the first draft, which returned
200 and rendered Tana Bana under Kalo Dhaago's domain. The matcher skipped any
path that looked like a file (`.test`, `.com.np`), so `/other-host` reached
`[site]` without a rewrite. Fixed by rewriting all paths except the three
prefixes; the probe above is the regression check (to become an e2e test at M2).
