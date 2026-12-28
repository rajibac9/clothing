/**
 * Dev tool: screenshots of the main routes, and of the home walk at every
 * beat, at 390×780 and 1440×900 into reports/screens/ for visual review.
 * Usage (server running):
 *   node scripts/screens.mjs http://localhost:3130 [--at=2026-12-20T15:15:00Z] [--reduced] [--tag=name]
 * --at fixes the device clock (21:00 Kathmandu = 15:15Z), so the shutter,
 * status lines and night tint show that hour.
 * Walk positions come from the blocks on the page (data-block), so a store
 * with fewer blocks still gets one shot per beat.
 */

import { mkdirSync } from "node:fs";
import { chromium } from "@playwright/test";

const origin = process.argv.find((a) => a.startsWith("http")) ?? "http://localhost:3130";
const reduced = process.argv.includes("--reduced");
const at = process.argv.find((a) => a.startsWith("--at="))?.slice(5);
const suffix = (process.argv.find((a) => a.startsWith("--tag="))?.slice(6) ?? "") + (reduced ? "-rm" : "");
const routes = { home: "/", piece: process.env.PIECE ?? "/piece/dhaka-overshirt", rail: process.env.RAIL ?? "/collection/winter-drop", visit: "/visit", bag: "/bag" };
mkdirSync("reports/screens", { recursive: true });
const browser = await chromium.launch({ channel: "chrome" });
for (const [vw, vh, tag] of [[390, 780, "phone"], [1440, 900, "desktop"]]) {
  const page = await browser.newPage({
    viewport: { width: Number(vw), height: Number(vh) },
    reducedMotion: reduced ? "reduce" : "no-preference",
  });
  if (at) await page.clock.setFixedTime(new Date(at));
  for (const [name, path] of Object.entries(routes)) {
    await page.goto(origin + path);
    await page.waitForTimeout(300);
    await page.screenshot({ path: `reports/screens/${tag}-${name}${suffix}.png` });
  }
  // the walk: each block's landing, plus mid-move frames for moving blocks
  await page.goto(origin + "/");
  await page.waitForTimeout(400);
  // exact positions: switch snapping off for the review shots
  await page.evaluate(() => (document.documentElement.style.scrollSnapType = "none"));
  const stops = await page.$$eval("[data-block]", (blocks) =>
    blocks.flatMap((b) => {
      const top = b.getBoundingClientRect().top + scrollY;
      const len = parseFloat(getComputedStyle(b).getPropertyValue("--len")) * innerHeight;
      const id = b.getAttribute("data-block");
      const out = [{ name: `${id}-0`, y: top }];
      if (id === "street" || id === "roof" || id === "loop") out.push({ name: `${id}-mid`, y: top + len * 0.3 }, { name: `${id}-end`, y: top + len * 0.98 });
      return out;
    }),
  );
  for (const stop of stops) {
    await page.evaluate((y) => window.scrollTo({ top: y, behavior: "instant" }), Math.round(stop.y));
    await page.waitForTimeout(250);
    await page.screenshot({ path: `reports/screens/${tag}-walk-${stop.name}${suffix}.png` });
  }
  await page.close();
}
await browser.close();
console.log("screens written to reports/screens/");
