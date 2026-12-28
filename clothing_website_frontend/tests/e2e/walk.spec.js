// The home walk (STORYBOARD §1, BIBLE §2–§4) on placeholder plates:
// beats land where the storyboard says, the cut is hard, every station keeps
// the 390×780 contract, the shutter follows the clock, and the walk still
// works with reduced motion, without JS, and on short screens (stacked).
import { expect, test } from "@playwright/test";

/** Kathmandu 12:00 (open) and 21:00 (closed, night) on a Sunday, as UTC. */
const NOON = new Date("2026-12-20T06:15:00Z");
const NINE_PM = new Date("2026-12-20T15:15:00Z");

/** @param {import("@playwright/test").Page} page */
const blocks = (page) =>
  page.$$eval("[data-block]", (els) => els.map((b) => ({ id: b.getAttribute("data-block"), top: b.getBoundingClientRect().top + scrollY })));

/** Scroll to an exact position with snapping off (snap itself is tested separately). @param {import("@playwright/test").Page} page @param {number} y */
async function scrollExact(page, y) {
  await page.evaluate((top) => {
    document.documentElement.style.scrollSnapType = "none";
    window.scrollTo({ top, behavior: "instant" });
  }, Math.round(y));
  await page.waitForTimeout(120);
}

/** The shutter's raised share, read from the mover's transform (−rise × opening height). @param {import("@playwright/test").Page} page @param {string} block */
const shutter = (page, block) =>
  page.$eval(`[data-block="${block}"] [data-plate="P2"] g g`, (g) => {
    const m = new DOMMatrixReadOnly(getComputedStyle(g).transform);
    return Math.round((-m.f / 292) * 100) / 100 + 0; // + 0 turns −0 into 0
  });

/** @param {import("@playwright/test").Locator} el @param {number} h */
async function inViewport(el, h) {
  const box = await el.boundingBox();
  expect(box, "element is rendered").not.toBeNull();
  if (!box) return;
  expect(box.y).toBeGreaterThanOrEqual(-0.5);
  expect(box.y + box.height).toBeLessThanOrEqual(h + 0.5);
}

test.describe("story mode (scroll timelines)", () => {
  test.skip(({ browserName }) => browserName !== "chromium", "Chrome has scroll-driven animations");

  test("beats land at the storyboard's scroll positions", async ({ page }, info) => {
    await page.goto("/");
    const vh = page.viewportSize()?.height ?? 0;
    const at = Object.fromEntries((await blocks(page)).map((b) => [b.id, Math.round((b.top / vh) * 100) / 100]));
    // kalo dhaago has no detail stills, so "up close" (B5b) drops and later blocks move up 0.8
    expect(at).toEqual({ street: 0, door: 0.45, "rail-0": 1.65, "rail-1": 2.85, index: 4.05, roof: 4.85, loop: 7.05 });
    expect(info.project.name).toBeTruthy();
  });

  test("the cut is hard: the door frame is hidden until its block reaches the top", async ({ page }) => {
    await page.goto("/");
    const vh = page.viewportSize()?.height ?? 0;
    const frame = (/** @type {string} */ id) =>
      page.$eval(`[data-block="${id}"] > div`, (f) => getComputedStyle(f).clipPath);
    await scrollExact(page, 0.44 * vh);
    await expect.poll(() => frame("street")).toBe("none");
    await expect.poll(() => frame("door")).toMatch(/^inset\(0(px)? 0(px)? 100%/); // clipped away, still in the tab order
    await scrollExact(page, 0.45 * vh);
    await expect.poll(() => frame("door")).toBe("none");
  });

  test("keyboard: Tab from the band reaches the door station, which shows itself", async ({ page }, info) => {
    test.skip(info.project.name !== "desktop", "keyboard path on desktop");
    await page.goto("/");
    await page.getByRole("link", { name: /Straight to the clothes/ }).focus();
    await page.keyboard.press("Tab"); // past the cue and delivery text: next focusable is in the door block
    const inDoor = await page.evaluate(() => !!document.activeElement?.closest('[data-block="door"]'));
    expect(inDoor).toBe(true);
    const clip = await page.$eval('[data-block="door"] > div', (f) => getComputedStyle(f).clipPath);
    expect(clip).toBe("none");
  });

  test("every station keeps the phone contract: garment 44–598, dock 598–780, all buy controls on screen", async ({ page }, info) => {
    test.skip(info.project.name === "desktop", "phone contract");
    await page.goto("/");
    if (info.project.name === "phone") await expect(page.getByRole("button", { name: "Add to Bag" }).first()).toBeVisible();
    const stations = (await blocks(page)).filter((b) => b.id === "door" || b.id?.startsWith("rail-"));
    expect(stations.length).toBe(3);
    for (const s of stations) {
      await scrollExact(page, s.top);
      const root = page.locator(`[data-block="${s.id}"]`);
      const g = await root.locator("[data-garment]").boundingBox();
      expect(Math.round(g?.y ?? 0), `${s.id} box top`).toBe(44);
      expect(Math.round((g?.y ?? 0) + (g?.height ?? 0)), `${s.id} box bottom`).toBe(598);
      const dock = root.locator("form[aria-label^='Buy']");
      const d = await dock.boundingBox();
      expect(Math.round(d?.y ?? 0)).toBe(598);
      await inViewport(dock.getByText("INCL. VAT"), 780);
      await inViewport(dock.getByText(/COD/), 780);
      await inViewport(dock.locator("label:has(input[name='text'])").first(), 780);
      await inViewport(dock.getByRole("button", { name: /Order on WhatsApp|Gone/ }), 780);
      if (info.project.name === "phone") await inViewport(dock.getByRole("button", { name: "Add to Bag" }), 780);
      // the bar's lower edge is the hook line
      const bar = await root.locator("[data-bar]").boundingBox();
      expect(Math.round((bar?.y ?? 0) + (bar?.height ?? 0))).toBe(44);
    }
  });

  test("desktop: the door hangs at x 0.50 on its bar; no garment runs under the dock (1440, 1280, 1024)", async ({ page }, info) => {
    test.skip(info.project.name !== "desktop", "desktop layout");
    for (const [w, h] of [[1440, 900], [1280, 800], [1024, 768]]) {
      await page.setViewportSize({ width: w, height: h });
      await page.goto("/");
      const stations = (await blocks(page)).filter((b) => b.id === "door" || b.id?.startsWith("rail-"));
      for (const s of stations) {
        await scrollExact(page, s.top);
        const root = page.locator(`[data-block="${s.id}"]`);
        const g = await root.locator("[data-garment]").boundingBox();
        const d = await root.locator("form[aria-label^='Buy']").boundingBox();
        const bar = await root.locator("[data-bar]").boundingBox();
        if (!g || !d || !bar) throw new Error(`${s.id} not rendered at ${w}`);
        const overlap = Math.min(g.x + g.width, d.x + d.width) - Math.max(g.x, d.x);
        expect(overlap, `${s.id} garment vs dock at ${w}`).toBeLessThanOrEqual(0);
        expect(g.x, `${s.id} left edge at ${w}`).toBeGreaterThanOrEqual(0);
        expect(g.x + g.width, `${s.id} right edge at ${w}`).toBeLessThanOrEqual(w);
        expect(g.width, `${s.id} width at ${w}`).toBeGreaterThanOrEqual(300);
        expect(Math.round(bar.y + bar.height), `${s.id} hook line at ${w}`).toBe(Math.round(g.y));
        if (s.id === "door") {
          const centre = g.x + g.width / 2;
          expect(Math.abs(centre - w / 2), `door centre at ${w}`).toBeLessThan(10); // x 0.50 (scrollbar aside)
          expect(Math.abs(bar.x + bar.width / 2 - centre), "the bar is under the garment").toBeLessThan(10);
        }
      }
    }
  });

  test("five garment aspects hang from the hook line and stay inside the box", async ({ page }, info) => {
    test.skip(info.project.name !== "phone", "phone contract");
    await page.goto("/");
    const door = (await blocks(page)).find((b) => b.id === "door");
    await scrollExact(page, door?.top ?? 0);
    for (const r of [0.4, 0.55, 0.65, 0.714, 0.78]) {
      // a flat test rectangle of aspect r, injected for this check only (never a garment)
      const out = await page.evaluate(async (ratio) => {
        const fig = /** @type {HTMLElement} */ (document.querySelector('[data-block="door"] [data-garment]'));
        const img = document.createElement("img");
        const w = Math.round(1000 * ratio);
        img.src = `data:image/svg+xml,${encodeURIComponent(`<svg xmlns="http://www.w3.org/2000/svg" width="${w}" height="1000"/>`)}`;
        fig.querySelector("a")?.replaceChildren(img);
        await img.decode();
        const box = img.getBoundingClientRect();
        const scale = Math.min(box.width / w, box.height / 1000);
        return { top: box.top, contentW: w * scale, contentH: 1000 * scale, boxH: box.height, fit: getComputedStyle(img).objectPosition };
      }, r);
      expect(Math.round(out.top)).toBe(44);
      expect(out.contentW).toBeLessThanOrEqual(390.5);
      expect(out.contentH).toBeLessThanOrEqual(554.5);
      expect(out.fit).toBe("50% 0%"); // top-aligned: the hook stays on the bar
    }
  });

  test("snap lands a flick near the door on the door", async ({ page }, info) => {
    test.skip(info.project.name !== "phone", "one viewport is enough");
    await page.goto("/");
    await page.evaluate(() => window.scrollTo({ top: 330, behavior: "instant" }));
    await page.waitForTimeout(400);
    expect(await page.evaluate(() => Math.round(scrollY))).toBe(351);
  });

  test("open at noon: shutter rests 15% up and rises to 100% by 0.40 screen", async ({ page }, info) => {
    test.skip(info.project.name === "phone-nojs", "the clock script is JS");
    await page.clock.setFixedTime(NOON);
    await page.goto("/");
    await expect(page.locator("html")).toHaveAttribute("data-shop", "open");
    const vh = page.viewportSize()?.height ?? 0;
    await expect.poll(() => shutter(page, "street")).toBe(0.15);
    await scrollExact(page, 0.2 * vh);
    await expect.poll(() => shutter(page, "street")).toBeCloseTo(0.15 + 0.85 * 0.5, 1);
    await scrollExact(page, 0.4 * vh);
    await expect.poll(() => shutter(page, "street")).toBe(1);
    await expect(page.getByText("shutter's up.")).toBeVisible();
  });

  test("21:00: closed, night tint 25%, shutter down and up by 0.30 screen, orders any time", async ({ page }, info) => {
    test.skip(info.project.name === "phone-nojs", "the clock script is JS");
    await page.clock.setFixedTime(NINE_PM);
    await page.goto("/");
    const html = page.locator("html");
    await expect(html).toHaveAttribute("data-shop", "closed");
    await expect(html).toHaveAttribute("data-sky", "night");
    await expect(page.getByText(/Orders any time/).filter({ visible: true }).first()).toBeVisible();
    await expect.poll(() => shutter(page, "street")).toBe(0);
    const tint = await page.$eval('[data-block="street"] [data-tint]', (t) => getComputedStyle(t).backgroundColor);
    expect(tint).toMatch(/0\.25\)$/);
    // the signboard is DOM above the tint: never tinted
    const boardOverTint = await page.$eval('[data-block="street"] [data-tint]', (t) => {
      const board = t.parentElement?.querySelector("[data-signboard]");
      return board ? !!(t.compareDocumentPosition(board) & Node.DOCUMENT_POSITION_FOLLOWING) : false;
    });
    expect(boardOverTint).toBe(true); // painted after the tint
    // STORYBOARD 21:00 first line: "ORDERS ANY TIME · SHOP OPENS 10:00" (time via CSS content)
    const line = page.locator('[data-block="street"] section [data-when="closed-later"]');
    await expect(line).toBeVisible();
    expect(await line.locator(".clock-opens").evaluate((el) => getComputedStyle(el, "::after").content)).toBe('"10:00"');
    const vh = page.viewportSize()?.height ?? 0;
    await scrollExact(page, 0.3 * vh);
    await expect.poll(() => shutter(page, "street")).toBe(1);
    // the loop closes on the clock: back to rest at the end of B8
    const loop = (await blocks(page)).find((b) => b.id === "loop");
    await scrollExact(page, (loop?.top ?? 0) + 0.6 * vh);
    await expect.poll(() => shutter(page, "loop")).toBe(0);
  });

  test("the visit card waits for the roof to finish rising", async ({ page }) => {
    await page.goto("/");
    const vh = page.viewportSize()?.height ?? 0;
    const roof = (await blocks(page)).find((b) => b.id === "roof");
    const card = page.locator('[data-block="roof"] section[aria-label="The shop"]');
    const clip = () => card.evaluate((c) => getComputedStyle(c).clipPath);
    await scrollExact(page, (roof?.top ?? 0) + 0.4 * vh);
    await expect.poll(() => clip()).not.toBe("none"); // no DOM during the rise
    await scrollExact(page, (roof?.top ?? 0) + 0.85 * vh);
    await expect.poll(() => clip()).toBe("none");
    await expect(card.getByRole("link", { name: "Get directions" })).toBeVisible();
  });

  test("each station is announced politely once reached", async ({ page }, info) => {
    test.skip(info.project.name === "phone-nojs", "needs the engine island");
    await page.goto("/");
    await expect(page.getByRole("button", { name: "Add to Bag" }).first()).toBeAttached();
    const door = (await blocks(page)).find((b) => b.id === "door");
    await scrollExact(page, door?.top ?? 0);
    await expect(page.locator("[data-walk-live]")).toHaveText("On the door: Leather biker jacket, NPR 16,500.");
    await expect(page.locator("html")).toHaveAttribute("data-engine", "t0");
  });
});

test("reduced motion: the shutter never moves with scroll; it cross-fades open", async ({ browser }, info) => {
  test.skip(info.project.name !== "phone", "one viewport is enough");
  const ctx = await browser.newContext({ viewport: { width: 390, height: 780 }, reducedMotion: "reduce" });
  const page = await ctx.newPage();
  await page.clock.setFixedTime(NOON);
  await page.goto("/");
  await expect(page.locator("html")).toHaveAttribute("data-engine", "t0");
  await expect.poll(() => shutter(page, "street")).toBe(0.15);
  await scrollExact(page, 0.2 * 780);
  await page.waitForTimeout(300);
  expect(await shutter(page, "street")).toBe(0.15); // no motion
  await scrollExact(page, 0.42 * 780);
  await expect(page.locator('[data-block="street"]')).toHaveAttribute("data-open", "");
  await expect
    .poll(() => page.$eval('[data-block="street"] [data-plate="P2"] g g', (g) => getComputedStyle(g).opacity))
    .toBe("0");
  await ctx.close();
});

test("short screens stack the blocks and stay fully shoppable", async ({ browser }, info) => {
  test.skip(info.project.name !== "phone", "one viewport is enough");
  const ctx = await browser.newContext({ viewport: { width: 780, height: 390 } });
  const page = await ctx.newPage();
  await page.goto("/");
  const pos = await page.$eval('[data-block="door"] > div', (f) => getComputedStyle(f).position);
  expect(pos).toBe("relative"); // not pinned
  await page.getByRole("link", { name: /Straight to the clothes/ }).click();
  const door = page.locator('[data-block="door"]');
  await door.getByRole("button", { name: /Order on WhatsApp/ }).scrollIntoViewIfNeeded();
  await expect(door.getByRole("button", { name: /Order on WhatsApp/ })).toBeVisible();
  await ctx.close();
});
