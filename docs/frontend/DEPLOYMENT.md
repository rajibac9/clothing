# Deployment (Phase 26)

## Environment variables

```text
VITE_API_BASE_URL   -- e.g. https://api.erpfornepal.com/api/v1
VITE_APP_ENV         -- development | staging | production
```

Everything under `VITE_*` is compiled into the client bundle and must be
treated as public (spec section 84) — no secret, API key, or credential
belongs here. `.env.example` documents both; `.env.development` ships
with the local default (`http://localhost:8000/api/v1`) so `npm run dev`
works immediately after `npm install` against a locally running backend.

## Backend configuration this phase required

Two small, additive changes to `config/settings/base.py`/`.env` so the
two halves can talk to each other at all in development — no route,
model, or app code touched:

- `CORS_ALLOWED_ORIGINS` includes `http://localhost:5173` (Vite's
  default dev port) alongside whatever origins were already there.
- `CORS_ALLOW_HEADERS` explicitly includes `x-tenant-id` (django-cors-
  headers' own default list doesn't know about this project's custom
  header — without this, a real browser blocks the preflight for every
  tenant-scoped request before it's ever sent).

A production deployment needs its own real frontend origin added to
`CORS_ALLOWED_ORIGINS` the same way.

## Build

```bash
cd frontend
npm install
npm run build      # tsc -b && vite build -> frontend/dist/
```

Verified clean in this phase: zero TypeScript errors, zero blocking
lint errors (`oxlint`, a handful of non-blocking style warnings only),
21/21 tests passing (`npm test`). Output (this phase's build):

```text
dist/index.html                     0.71 kB
dist/assets/index-*.css            27.96 kB (gzip  6.10 kB)
dist/assets/vendor-query-*.js      43.07 kB (gzip 13.02 kB)
dist/assets/vendor-react-*.js     304.33 kB (gzip 96.13 kB)
dist/assets/index-*.js            328.70 kB (gzip 89.54 kB)
```

`vendor-react`/`vendor-query`/`vendor-charts` are split into their own
chunks (`vite.config.ts`'s `manualChunks`) so a route change re-fetches
only app code, not React/Query/Recharts again.

## Serving `dist/`

A static file server (Nginx, a CDN, or Django's own `whitenoise` if
co-hosted) serving `frontend/dist/` with a SPA fallback (any unknown
path → `index.html`, since routing is entirely client-side via
`react-router-dom`). No server-side rendering — this is a pure SPA.

## What was NOT set up this phase

CI pipeline config (GitHub Actions or similar) to run `build`/`lint`/
`test` automatically, and a Dockerfile for the frontend (the backend
already has its own `Dockerfile`/`docker-compose.yml`, unmodified by
this phase). Both are natural next steps once a hosting target is
chosen, rather than guessed at here.
