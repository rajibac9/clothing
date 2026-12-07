# End-to-end tests

Real backend + real frontend, no network call mocked (Phase 26 spec
sections 80-82). This is the one layer of testing whose entire job is
proving the two halves actually work together end to end.

## One-time setup

```bash
# 1. Backend running (from backend/):
cd backend
python manage.py runserver

# 2. Seed the one deterministic E2E tenant + owner account -- there is
#    no self-service "create a business" flow to drive through the UI
#    (apps.tenants.views.TenantViewSet.create requires a platform
#    superadmin, Phase 02 spec section 26), so this seeds it directly:
python manage.py seed_e2e_fixtures

# 3. Playwright's own browser binary (one-time):
cd frontend
npx playwright install chromium
```

## Running

```bash
npm run test:e2e            # headless, starts its own Vite dev server
npm run test:e2e -- --headed
npm run test:e2e -- --ui     # Playwright's interactive UI mode
npx playwright show-report   # after a run, opens the HTML report
```

`playwright.config.ts` starts the Vite dev server itself
(`reuseExistingServer` if one is already running on :5173) but does
**not** start the Django backend -- that has its own real lifecycle
(Postgres, migrations) this config has no business owning.

## What's covered

- `retailer-workflow.spec.ts` -- the full retailer journey: login,
  create a branch/warehouse/category, create and activate a product,
  receive stock, create a customer, place a sale, confirm it, fulfill
  it (the step that actually moves stock), record payment, and verify
  the result shows up on the Inventory list, the Dashboard, and the
  Reports Center -- never a mocked assertion, every check reads the
  same page a real user would.

## What's deliberately not here

- An e-commerce sync workflow (spec section 81): no order-sync engine
  exists behind `Store`/`StoreAPICredential` on the backend (documented
  since Phase 24/26), so there is no real flow to drive an E2E test
  through -- writing one would test a fabricated capability, not the
  product.
- A dedicated "error recovery" spec simulating a website outage (spec
  section 82): same reason -- there's no website integration to go
  down. The interceptor-level tests in `src/api/client.test.ts` cover
  the adjacent, real property (a failed request never corrupts session
  state or loops a refresh forever).
