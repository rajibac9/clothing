# ERPFORNEPAL Frontend

The React ERP dashboard (Phase 26) — consumes the Django/DRF backend in
`../` via `/api/v1/`. See `../docs/frontend/` for full architecture
documentation, starting with `FRONTEND_ARCHITECTURE.md`.

## Setup

```bash
npm install
cp .env.example .env.development   # defaults to http://localhost:8000/api/v1
npm run dev                        # http://localhost:5173
```

The backend must be running separately (`python manage.py runserver`
from the repo root) with `http://localhost:5173` present in its
`CORS_ALLOWED_ORIGINS` (already the case in `.env.example` at the repo
root as of Phase 26).

## Scripts

```bash
npm run dev       # Vite dev server with HMR
npm run build     # tsc -b && vite build -> dist/
npm run preview   # serve the production build locally
npm run lint      # oxlint
npm test          # vitest run
```

## Project layout

See `../docs/frontend/FRONTEND_ARCHITECTURE.md` for the full folder map
and layering rules (`features → api/services → api/client → backend`,
never a component calling `axios` directly).
