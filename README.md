# ERPFORNEPAL

A multi-tenant General Retail ERP platform backend. This repository is the
**Phase 01 foundation only** — see [Development Rules](#development-rules)
before adding anything beyond what's already here.

## Project Overview

ERPFORNEPAL is designed to serve many kinds of retail businesses (general
retail, fashion, footwear, electronics, cosmetics, grocery, furniture,
jewelry, books/stationery, and others) on one shared, configurable core —
not one architecture per industry. Products, categories, attributes,
pricing, inventory, and reporting are all meant to be configuration on top
of a common data model, added in later phases.

Phase 01 delivers the backend skeleton every later phase builds on: a
Django + DRF project wired to PostgreSQL, environment-based settings,
versioned API structure, a health check, centralized logging and error
handling, CORS, a testing setup, and Docker support. **No business
modules (products, inventory, sales, customers, tenants, etc.) exist yet.**

## Technology Stack

| Concern              | Choice                              |
|-----------------------|--------------------------------------|
| Language              | Python 3.12                          |
| Web framework         | Django 5.2 (LTS)                     |
| API framework         | Django REST Framework 3.16           |
| Database              | PostgreSQL 16                        |
| Env/config            | django-environ                       |
| CORS                  | django-cors-headers                  |
| Dev server            | Django's runserver                   |
| Production server     | gunicorn + WhiteNoise (static files) |
| Containerization      | Docker / Docker Compose              |
| Future infrastructure | Redis, Celery (not wired up yet)     |

## Requirements

- Python 3.12+
- PostgreSQL 14+ (16 recommended)
- pip / venv
- Docker & Docker Compose (optional, for containerized dev)

## Project Structure

```
ERPFORNEPAL/
├── manage.py
├── config/                    # Project-level configuration (not a business app)
│   ├── settings/
│   │   ├── base.py            # Shared settings
│   │   ├── development.py     # Local dev overrides
│   │   └── production.py      # Production-hardened overrides
│   ├── api/
│   │   ├── urls.py            # /api/ -> dispatches to versions
│   │   └── v1/
│   │       ├── urls.py        # /api/v1/ routes
│   │       └── views.py       # Health check (Phase 01's only view)
│   ├── urls.py                # Root URLConf (admin/ + api/)
│   ├── wsgi.py
│   └── asgi.py
├── apps/                      # Business/domain apps live here (Phase 02+). Empty for now.
├── common/                    # Cross-cutting, reusable code — no business logic
│   ├── exceptions/            # Centralized DRF exception handler + base ApplicationError
│   ├── middleware/            # (empty — reserved for future cross-cutting middleware)
│   ├── pagination/            # StandardResultsSetPagination
│   ├── permissions/           # (empty — real permissions arrive with Phase 02 tenancy)
│   ├── utilities/             # APIResponse success-envelope helper
│   └── validators/            # (empty — added as cross-cutting validators are needed)
├── tests/
│   └── test_health.py
├── requirements/
│   ├── base.txt
│   ├── development.txt
│   └── production.txt
├── logs/                      # Rotating application log files (gitignored contents)
├── staticfiles/ mediafiles/   # collectstatic / uploaded-media targets (gitignored)
├── .env / .env.example
├── .gitignore
├── pytest.ini
├── Dockerfile
└── docker-compose.yml
```

**Structural note (deviation from the originally suggested layout):** the
health check and API-versioning routes live under `config/api/v1/`
instead of inside a dedicated app under `apps/`. `apps/` is reserved for
future business domains (products, tenants, sales, ...); the health check
and version dispatch are platform infrastructure, not a business module,
so they stay in `config/` alongside the rest of the project wiring.

## Environment Setup

1. Copy the example environment file and fill in real values:

   ```bash
   cp .env.example .env
   ```

2. Generate a real `DJANGO_SECRET_KEY`:

   ```bash
   python -c "from django.core.management.utils import get_random_secret_key; print(get_random_secret_key())"
   ```

3. Never commit `.env`. `.gitignore` already excludes it.

## PostgreSQL Setup

Local (non-Docker):

```bash
createdb erpfornepal
createuser erpfornepal --pwprompt
# grant the user access to the database, e.g. via psql:
psql -d erpfornepal -c "GRANT ALL PRIVILEGES ON DATABASE erpfornepal TO erpfornepal;"
```

Match `POSTGRES_DB` / `POSTGRES_USER` / `POSTGRES_PASSWORD` /
`POSTGRES_HOST` / `POSTGRES_PORT` in `.env` to whatever you created.
SQLite is not supported anywhere in this project, by design.

## Installation

```bash
python3 -m venv .venv
source .venv/bin/activate
pip install -r requirements/development.txt
```

## Running the Development Server

```bash
python manage.py migrate
python manage.py runserver
```

`manage.py` defaults `DJANGO_SETTINGS_MODULE` to
`config.settings.development` when it isn't already set, so the command
above is enough for local work. Deployments must set
`DJANGO_SETTINGS_MODULE=config.settings.production` explicitly.

## Running Tests

Either the Django test runner:

```bash
python manage.py test
```

or pytest (configured via `pytest.ini`):

```bash
pytest
```

## API

All API routes are versioned under `/api/v1/`.

| Method | Endpoint           | Auth required | Description                     |
|--------|---------------------|:--------------:|----------------------------------|
| GET    | `/api/v1/health/`   | No             | Liveness check → `{"status": "ok"}` |

Every other endpoint added in later phases requires authentication by
default (`DEFAULT_PERMISSION_CLASSES = [IsAuthenticated]`) unless it
explicitly opts out, the way the health check does.

### Response shape

Errors (from the centralized exception handler) are always:

```json
{
  "success": false,
  "message": "Validation failed.",
  "errors": { "field": ["This field is required."] }
}
```

`errors` is omitted when there's nothing field-specific to report.
Business endpoints in later phases return success responses via
`common.utilities.response.APIResponse.success(...)` for the same
consistency on the success side.

## Docker

```bash
docker compose up --build
```

This starts:
- `db` — PostgreSQL 16, with a named volume for persistence
- `web` — Django dev server on `http://localhost:8000`, built with
  `requirements/development.txt`

The `Dockerfile` itself defaults to `requirements/production.txt` and
runs `gunicorn` — that's what a production image build uses;
`docker-compose.yml` overrides both for local development.

Redis and Celery are deliberately not part of this stack yet — they're
added when a later phase introduces something that actually needs a
queue or background jobs.

## Development Rules

These apply to every phase, not just this one:

1. The backend is the single source of truth. Frontends never talk to
   PostgreSQL directly.
2. Never trust client-supplied data; validate and authorize everything
   server-side.
3. Never hard-code secrets (keys, passwords, credentials) — environment
   variables only.
4. No SQLite, ever, in this project.
5. `apps/` holds business domains only — one Django app per domain,
   added in the phase that needs it. Don't pre-create empty app shells.
6. `common/` holds genuinely cross-cutting code only. Business logic
   belongs in its own app, not here.
7. Every list endpoint paginates via
   `common.pagination.pagination.StandardResultsSetPagination` (the
   project default) unless there's a specific reason not to.
8. Every error response goes through the centralized exception handler —
   don't hand-roll error JSON in a view.
9. Production settings (`config/settings/production.py`) must stay at
   least as strict as they are today; loosen only with a documented
   reason.
10. Don't hard-code assumptions that don't hold across retail verticals:
    one branch, one product type, one currency, one country, one
    language. Configuration, not code, should express those differences.

## Current Phase

**Phase 01 — Backend Foundation.** No business modules (tenants, users,
products, inventory, sales, POS, etc.) exist yet. See the project's phase
plan for what's coming next; do not start implementing later-phase
modules against this foundation without confirming the plan.
