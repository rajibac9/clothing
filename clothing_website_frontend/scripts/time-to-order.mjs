/**
 * Lab timing for the 12-second rule (BUILD_PLAN M2): cold load of a piece
 * page under Slow 4G + 4× CPU slowdown, then pick a size and order.
 * Measures the machine part only: navigation start → WhatsApp request.
 * The shopper's own decision time is not included.
 *
 * Throttle = Chrome DevTools "Slow 4G": 562.5 ms latency, 1.44 Mbps down,
 * 675 kbps up; CPU 4× slower.
 *
 * Usage (server running): node scripts/time-to-order.mjs http://localhost:3130 /piece/boxy-tee S [runs=5]
 * Path "/" times STORYBOARD path 0 on home: tap "Straight to the clothes"
 * (a native anchor, works before hydration), then the door station's dock.
 */

import { chromium } from "@playwright/test";

const [origin = "http://localhost:3130", path = "/piece/boxy-tee", size = "S", runsArg = "5"] = process.argv.slice(2);
const runs = Number(runsArg);
const browser = await chromium.launch({ channel: "chrome" });
/** @type {{ total: number, controls: number, hydrated: number }[]} */
const results = [];

for (let i = 0; i < runs; i++) {
  const context = await browser.newContext({ viewport: { width: 390, height: 780 }, hasTouch: true });
  const page = await context.newPage();
  const cdp = await context.newCDPSession(page);
  await cdp.send("Network.enable");
  await cdp.send("Network.setCacheDisabled", { cacheDisabled: true });
  await cdp.send("Network.emulateNetworkConditions", {
    offline: false, latency: 562.5, downloadThroughput: (1.44 * 1024 * 1024) / 8, uploadThroughput: (675 * 1024) / 8,
  });
  await cdp.send("Emulation.setCPUThrottlingRate", { rate: 4 });
  let orderedAt = 0;
  await page.route("https://wa.me/**", (route) => {
    orderedAt = performance.now();
    return route.fulfill({ status: 200, body: "ok" });
  });

  const t0 = performance.now();
  await page.goto(origin + path, { waitUntil: "commit" });
  const home = path === "/";
  const scope = home ? page.locator('[data-block="door"]') : page.locator("main");
  if (home) await page.getByRole("link", { name: /Straight to the clothes/ }).click();
  const label = scope.locator(`label:has(input[data-size='${size}'])`).first();
  await label.waitFor({ state: "visible" });
  const controls = performance.now() - t0;
  await scope.getByRole("button", { name: "Add to Bag" }).waitFor({ state: "visible" });
  const hydrated = performance.now() - t0;
  await label.click();
  await scope.getByRole("button", { name: /Order on WhatsApp/ }).click();
  while (!orderedAt) await page.waitForTimeout(20);
  results.push({ total: orderedAt - t0, controls, hydrated });
  await context.close();
}
await browser.close();

const fmt = (/** @type {number} */ ms) => `${(ms / 1000).toFixed(2)} s`;
results.forEach((r, i) => console.log(`  run ${i + 1}: buy controls ${fmt(r.controls)} · hydrated ${fmt(r.hydrated)} · order sent ${fmt(r.total)}`));
const worst = Math.max(...results.map((r) => r.total));
const median = results.map((r) => r.total).sort((a, b) => a - b)[Math.floor(results.length / 2)];
console.log(`${worst <= 12_000 ? "✓" : "✗"} time to order (machine part): median ${fmt(median)}, worst ${fmt(worst)} (limit 12 s)`);
process.exitCode = worst <= 12_000 ? 0 : 1;
