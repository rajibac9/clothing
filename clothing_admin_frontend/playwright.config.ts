import { defineConfig, devices } from "@playwright/test";

/**
 * End-to-end configuration (Phase 26 spec sections 80-82). Runs against
 * a REAL backend + a real Vite dev server -- never mocked network calls
 * -- because the whole point of this suite is proving the two halves
 * actually work together (spec section 91's own "do not move to the
 * next phase until Backend <-> Frontend <-> Auth <-> RBAC <-> ERP
 * Modules are successfully connected and the complete retailer workflow
 * works end to end").
 *
 * The Django backend is NOT started by this config -- Playwright's own
 * `webServer` option only manages one process cleanly for a project
 * this shape, and the backend already has its own lifecycle (a real
 * Postgres connection, migrations, seed data) this config has no
 * business owning. Start it yourself first:
 *
 *   cd ../backend && python manage.py runserver
 *
 * See e2e/README.md for the full one-time setup (seed data the
 * workflow expects, environment variables, how to run just one spec).
 */
export default defineConfig({
  testDir: "./e2e",
  fullyParallel: false, // the retailer workflow spec is stateful (it builds up one order start to finish)
  forbidOnly: !!process.env.CI,
  retries: process.env.CI ? 1 : 0,
  workers: 1,
  reporter: [["html", { open: "never" }], ["list"]],
  timeout: 30_000,

  use: {
    baseURL: process.env.E2E_BASE_URL ?? "http://localhost:5173",
    trace: "retain-on-failure",
    screenshot: "only-on-failure",
    video: "retain-on-failure",
  },

  projects: [
    { name: "chromium", use: { ...devices["Desktop Chrome"] } },
  ],

  webServer: {
    command: "npm run dev -- --port 5173",
    url: "http://localhost:5173",
    reuseExistingServer: !process.env.CI,
    timeout: 30_000,
  },
});
