# @playwright/test (+ @axe-core/playwright)

- Checked on: 2026-12-20 (by Claude, M0)
- Latest stable / pinned: @playwright/test **1.66.1** (released 2026-12-17); @axe-core/playwright **4.14.1** (released 2026-11-24). Both latest. Source: npm registry
- Licence: Playwright Apache-2.0; **@axe-core/playwright MPL-2.0** (file-level copyleft; fine for a dev-only test dependency we don't modify or ship)
- Size: build-only; browsers are downloaded separately (`npx playwright install`, not done yet).
- Peer requirements: next declares an optional peer `@playwright/test ^1.51.1` (match); axe needs node ≥ 22.12 (we run 22.19).
- Breaking changes: none known that affect us.
- Maintenance: playwright last published 2026-12-20.
- Why we need it:
  - the 390×780 Plinth contract (garment ≥ 546 px **and** buy controls visible without scrolling) can only be tested in a real browser;
  - so can no-JS, reduced-motion and blocked-WebGL tiers;
  - axe replaces the jsx-a11y lint we dropped (ADR 0011).
- Status: installed, **not used yet**. The first e2e specs arrive at M2 (the Plinth).
- Decision: **adopt**
