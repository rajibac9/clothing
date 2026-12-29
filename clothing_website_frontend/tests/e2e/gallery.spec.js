// Scenario A "Gallery" (ADR 0019) on closet-nepal (:3132). Its home is now the Rack (ADR 0023), so this runs on /gallery.
// No-JS: the T0 page (baked stills behind each print), every piece shoppable. With JS + WebGL: the 3D walk (axe clean);
// at a bay's snap point its print is on screen, pinned, and its label (price,
// sizes, Add to Bag, WhatsApp) is visible and never over the print (law 4).
import AxeBuilder from "@axe-core/playwright";
import { expect, test } from "@playwright/test";
import { holdMid } from "../../src/scenes/gallery/path.js";

const SITE = "http://localhost:3132/"; // closet-nepal, story "c-rack"
const HOME = `${SITE}gallery`;
const TANA = "http://localhost:3131";

test("every piece is shoppable without the 3D", async ({ page }, info) => {
  test.skip(info.project.name !== "phone-nojs", "the stacked page is what no-JS gets");
  await page.goto(HOME);
  const bays = page.locator("[data-bay]");
  await expect(bays).toHaveCount(7);
  await expect(page.locator("[data-gallery]")).not.toHaveAttribute("data-live", "");
  for (let i = 0; i < 7; i++) {
    const bay = bays.nth(i);
    await expect(bay.locator("img[data-garment-img]")).toHaveAttribute("src", /^\/assets\/samples\//);
    await expect(bay.locator("form")).toHaveAttribute("action", /^https:\/\/wa\.me\//);
  }
  // films (ADR 0019): present but empty and hidden, so nothing is fetched without the walk
  const films = page.locator("video[data-clip]");
  await expect(films).toHaveCount(2);
  for (const v of await films.all()) {
    await expect(v).not.toHaveAttribute("src", /./);
    await expect(v).toBeHidden();
  }
});

test("the walk pins each print and shows its label beside it", async ({ page }, info) => {
  test.skip(info.project.name === "phone-nojs", "needs JS");
  await page.goto(HOME);
  const webgl = await page.evaluate(() => Boolean(document.createElement("canvas").getContext("webgl2")));
  test.skip(!webgl, "no WebGL in this browser: the stacked page is the result (covered above)");

  const root = page.locator("[data-gallery]");
  await expect(root).toHaveAttribute("data-ready", "", { timeout: 20_000 });
  await expect(page.locator("[data-canvas] canvas")).toHaveCount(1);

  for (const i of [0, 1, 3]) { // 4:5 prints, cropped to its phone shape (DESIGN_SYSTEM §4)
    await page.evaluate((at) => {
      const el = /** @type {HTMLElement} */ (document.querySelector("[data-gallery]"));
      document.documentElement.style.scrollSnapType = "none";
      window.scrollTo({ top: el.getBoundingClientRect().top + window.scrollY + at * window.innerHeight, behavior: "instant" });
    }, holdMid(i));
    const bay = page.locator(`[data-bay="${i}"]`);
    await expect(bay).toHaveAttribute("data-on", "", { timeout: 10_000 });
    await page.waitForTimeout(1500); // let the camera settle and the label reveal

    const print = await bay.locator("[data-print]").boundingBox();
    const label = await bay.locator("form").boundingBox();
    const vp = /** @type {{ width: number, height: number }} */ (page.viewportSize());
    expect(print && label).toBeTruthy();
    if (!print || !label) return;
    // print on screen and big
    expect(print.y).toBeGreaterThanOrEqual(-1);
    expect(print.y + print.height).toBeLessThanOrEqual(vp.height + 1);
    if (info.project.name === "phone") {
      expect(print.height).toBeGreaterThanOrEqual(546 - 2);
      // the phone label is the 182 px dock and nothing else (no number or credit lines above it)
      const wall = await bay.locator("form").locator("..").boundingBox();
      expect(wall?.height).toBeLessThanOrEqual(183);
    }
    // the dock is visible and does not overlap the print
    await expect(bay.getByRole("button", { name: "Add to Bag" })).toBeVisible();
    await expect(bay.locator("form button[type='submit'], form a").last()).toBeVisible();
    const overlapX = Math.min(print.x + print.width, label.x + label.width) - Math.max(print.x, label.x);
    const overlapY = Math.min(print.y + print.height, label.y + label.height) - Math.max(print.y, label.y);
    expect(overlapX <= 1 || overlapY <= 1).toBe(true);
    expect(label.y + label.height).toBeLessThanOrEqual(vp.height + 1);
  }
  // axe needs JS, so it runs here, on the live walk with a bay held
  const axe = await new AxeBuilder({ page }).analyze();
  expect(axe.violations.map((v) => v.id)).toEqual([]);
});

/** @param {import("@playwright/test").Page} page @param {number} i */
async function holdBay(page, i) {
  await page.evaluate((at) => {
    const el = /** @type {HTMLElement} */ (document.querySelector("[data-gallery]"));
    document.documentElement.style.scrollSnapType = "none";
    window.scrollTo({ top: el.getBoundingClientRect().top + window.scrollY + at * window.innerHeight, behavior: "instant" });
  }, holdMid(i));
  await expect(page.locator(`[data-bay="${i}"]`)).toHaveAttribute("data-on", "", { timeout: 10_000 });
}

/** @param {import("@playwright/test").Page} page */
async function live(page) {
  await page.goto(HOME);
  const webgl = await page.evaluate(() => Boolean(document.createElement("canvas").getContext("webgl2")));
  test.skip(!webgl, "no WebGL: the stacked page is the result");
  await expect(page.locator("[data-gallery]")).toHaveAttribute("data-ready", "", { timeout: 20_000 });
}

test("a bay with a film plays it once on arrival and rests on its still", async ({ page }, info) => {
  test.skip(info.project.name === "phone-nojs", "needs JS");
  await live(page);
  const dress = page.locator('[data-bay="2"] video[data-clip]');
  const coat = page.locator('[data-bay="5"] video[data-clip]');
  // nothing is fetched before its bay comes near
  await expect(dress).not.toHaveAttribute("src", /./);
  await expect(coat).not.toHaveAttribute("src", /./);

  await holdBay(page, 2);
  await expect(dress).toHaveAttribute("src", /\/assets\/samples\/dress-turn\.mp4$/);
  await expect(dress).toHaveAttribute("data-playing", "", { timeout: 8_000 });
  await expect(coat).not.toHaveAttribute("src", /./); // bays 3 and 4 have no film, so bay 5's waits
  // 5 s, once: it ends and fades back to the identical still
  await expect(dress).not.toHaveAttribute("data-playing", "", { timeout: 12_000 }); // 5 s film; slack for a loaded runner
  expect(await dress.evaluate((v) => /** @type {HTMLVideoElement} */ (v).ended)).toBe(true);
  // timing marks for the real-phone check (PHONE_CHECK.md P2)
  const timing = await page.evaluate(() => ({
    live: performance.getEntriesByName("gallery:live").length,
    arrive: performance.getEntriesByName("gallery:arrive:2").length,
    start: performance.getEntriesByName("gallery:film-start:2").map((e) => e.duration),
  }));
  expect(timing.live).toBe(1);
  expect(timing.arrive).toBeGreaterThanOrEqual(1);
  expect(timing.start.length).toBeGreaterThanOrEqual(1);
  expect(timing.start[0]).toBeLessThan(8000);

  await holdBay(page, 4);
  await expect(coat).toHaveAttribute("src", /coat-walk\.mp4$/); // warmed one bay ahead
  expect(await dress.evaluate((v) => /** @type {HTMLVideoElement} */ (v).currentTime)).toBe(0); // rewound
});

test("reduced motion: films are never loaded or played", async ({ page }, info) => {
  test.skip(info.project.name !== "desktop", "once");
  await page.emulateMedia({ reducedMotion: "reduce" });
  await live(page);
  await holdBay(page, 2);
  await page.waitForTimeout(1000);
  await expect(page.locator('[data-bay="2"] video[data-clip]')).not.toHaveAttribute("src", /./);
  await expect(page.locator('[data-bay="2"] img[data-garment-img]')).toBeVisible();
});

// ---------- T0 and the story switch (ADR 0020) ----------

test("T0: each bay is one screen, the print exactly on its still's mount, the dock beside or under it", async ({ browser }, info) => {
  test.skip(info.project.name === "phone", "T0 is what no-JS gets: phone-nojs, and desktop in a no-JS context");
  const ctx = await browser.newContext({ viewport: info.project.use.viewport, javaScriptEnabled: false });
  const page = await ctx.newPage();
  await page.goto(HOME);
  const root = page.locator("[data-gallery]");
  await expect(root).toHaveAttribute("data-t0", "");
  const vp = /** @type {{ width: number, height: number }} */ (page.viewportSize());
  const n = await page.locator("[data-bay]").count();
  for (let i = 0; i < n; i++) {
    const bay = page.locator(`[data-bay="${i}"]`);
    await expect(bay).toHaveAttribute("data-still", "");
    await bay.evaluate((el) => el.scrollIntoView({ block: "start" }));
    const m = await bay.evaluate((el) => {
      const r = (/** @type {Element} */ e) => e.getBoundingClientRect();
      const cs = getComputedStyle(el);
      const f = (/** @type {string} */ k) => Number(cs.getPropertyValue(k));
      const still = r(/** @type {Element} */ (el.querySelector("picture img")));
      const print = r(/** @type {Element} */ (el.querySelector("[data-garment-img]")));
      const dock = r(/** @type {Element} */ (el.querySelector("form")));
      const bayR = r(el);
      return {
        mount: { x: still.x + f("--fx") * still.width, y: still.y + f("--fy") * still.height, w: f("--fw") * still.width, h: f("--fh") * still.height },
        print: { x: print.x, y: print.y, w: print.width, h: print.height },
        dock: { x: dock.x, y: dock.y, w: dock.width, h: dock.height },
        bay: { top: bayR.top, h: bayR.height },
      };
    });
    expect(Math.abs(m.bay.top)).toBeLessThanOrEqual(1);
    if (vp.width < 640) expect(m.print.h).toBeGreaterThanOrEqual(546 - 2); // every shape, the 4:5 suit included
    expect(Math.abs(m.bay.h - vp.height)).toBeLessThanOrEqual(1);
    for (const k of /** @type {const} */ (["x", "y", "w", "h"])) expect(Math.abs(m.print[k] - m.mount[k])).toBeLessThanOrEqual(2);
    // all on screen; the dock never over the print (law 4)
    expect(m.print.y).toBeGreaterThanOrEqual(0);
    expect(m.dock.y + m.dock.h).toBeLessThanOrEqual(vp.height + 1);
    const overlapX = Math.min(m.print.x + m.print.w, m.dock.x + m.dock.w) - Math.max(m.print.x, m.dock.x);
    const overlapY = Math.min(m.print.y + m.print.h, m.dock.y + m.dock.h) - Math.max(m.print.y, m.dock.y);
    expect(overlapX <= 1 || overlapY <= 1).toBe(true);
    await expect(bay.locator("form button[type='submit'], form a").last()).toBeVisible();
  }
  await ctx.close();
});

test("T0: the opening looks at the first niche through an arch", async ({ page }, info) => {
  test.skip(info.project.name !== "phone-nojs", "the no-JS opening");
  await page.goto(HOME);
  const win = page.locator("header [aria-hidden='true'] picture").first();
  await expect(win).toBeVisible();
  const box = await page.locator("header picture img").first().boundingBox();
  expect(box && box.width > 200 && box.height > 200).toBe(true);
});

test("story is store data: closet-nepal's home is the Rack, /rack points home; tana-bana keeps the Shutter", async ({ page, request }, info) => {
  test.skip(info.project.name !== "desktop", "once");
  const kalo = await (await request.get(SITE)).text();
  expect(kalo).toContain("data-rack");
  expect(kalo).not.toContain("data-gallery");
  const redirect = await request.get(`${SITE}rack`, { maxRedirects: 0 });
  expect(redirect.status()).toBe(307);
  expect(redirect.headers().location).toMatch(/\/$/);

  await page.goto(`${TANA}/`);
  await expect(page.locator("[data-walk]").first()).toBeAttached();
  await expect(page.locator("[data-gallery]")).toHaveCount(0);
  // the Gallery demo still works for a Shutter store, with its own stills
  await page.goto(`${TANA}/gallery`);
  await expect(page.locator("[data-gallery]")).toBeAttached();
});

test("the Gallery's web font is preloaded only where the Gallery renders", async ({ request }, info) => {
  test.skip(info.project.name !== "desktop", "once");
  const fontLinks = async (/** @type {string} */ url) => {
    const res = await request.get(url);
    return `${res.headers().link ?? ""}${await res.text()}`.match(/newsreader-400-latin\.woff2/g)?.length ?? 0;
  };
  expect(await fontLinks(HOME)).toBeGreaterThan(0);
  expect(await fontLinks(`${TANA}/`)).toBe(0);
  expect(await fontLinks(`${SITE}piece/boxy-tee`)).toBe(0);
  expect(await fontLinks(`${SITE}visit`)).toBe(0);
});
