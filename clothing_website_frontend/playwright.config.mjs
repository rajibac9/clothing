// Playwright e2e. Uses the installed Google Chrome (channel "chrome"), so no
// browser download is needed. Runs against a production build:
//   npm run build:e2e && npm run test:e2e
// (two builds: .next as shipped, and .next-shutter with closet-nepal pinned to
// the Shutter. Its home is prerendered, so a runtime switch can't do it.)
import { defineConfig } from "@playwright/test";

const PORT = 3130;

export default defineConfig({
  testDir: "tests/e2e",
  fullyParallel: true,
  // three next servers and WebGL pages share one machine: more workers only
  // starve them into timeouts (ADR 0020)
  workers: 6,
  reporter: [["list"]],
  timeout: 60_000,
  use: { baseURL: `http://localhost:${PORT}`, channel: "chrome", trace: "retain-on-failure" },
  webServer: [
    // closet-nepal pinned to the Shutter (its fixture home is now the Rack,
    // ADR 0023), so scenario B's specs and the Template Test run as before
    {
      command: `npx next start -p ${PORT}`,
      url: `http://localhost:${PORT}`,
      reuseExistingServer: false,
      env: { DEV_HOST_OVERRIDE: "closet-nepal.test", BACKEND_MODE: "fixtures", DEV_STORY_OVERRIDE: "b-shutter", NEXT_DIST_DIR: ".next-shutter" },
      timeout: 60_000,
    },
    // the second fixture store (textile, opposite palette) for the Template Test
    {
      command: `npx next start -p ${PORT + 1}`,
      url: `http://localhost:${PORT + 1}`,
      reuseExistingServer: false,
      env: { DEV_HOST_OVERRIDE: "tana-bana.test", BACKEND_MODE: "fixtures" },
      timeout: 60_000,
    },
    // closet-nepal as its data says: the Rack is its home (tests/e2e/rack.spec.js)
    {
      command: `npx next start -p ${PORT + 2}`,
      url: `http://localhost:${PORT + 2}`,
      reuseExistingServer: false,
      env: { DEV_HOST_OVERRIDE: "closet-nepal.test", BACKEND_MODE: "fixtures" },
      timeout: 60_000,
    },
  ],
  projects: [
    { name: "phone", use: { viewport: { width: 390, height: 780 }, hasTouch: true, isMobile: false } },
    { name: "phone-nojs", use: { viewport: { width: 390, height: 780 }, javaScriptEnabled: false } },
    { name: "desktop", use: { viewport: { width: 1440, height: 900 } } },
  ],
});
