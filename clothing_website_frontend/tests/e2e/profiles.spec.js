// Archetype profiles (BIBLE §10, rev 1.2) on the traditional fixture store,
// tana-bana (:3131, textile, atelier on, two shops, a colophon): the walk
// order, the fold threshold on the clock, B4a as a cut, the /atelier room,
// soft station light, the profile footer and nav. ARCHETYPES §7 e2e.
import AxeBuilder from "@axe-core/playwright";
import { expect, test } from "@playwright/test";

const TANA = "http://localhost:3131";

/** Kathmandu 12:00 (open) and 21:00 (closed) on a Sunday, as UTC. */
const NOON = new Date("2026-12-20T06:15:00Z");
const NINE_PM = new Date("2026-12-20T15:15:00Z");

/** Half of the opening's width, master units (K01 opening 270 / 2). */
const HALF_W = 135;

/** @param {import("@playwright/test").Page} page @param {number} y */
async function scrollExact(page, y) {
  await page.evaluate((top) => {
    document.documentElement.style.scrollSnapType = "none";
    window.scrollTo({ top, behavior: "instant" });
  }, Math.round(y));
  await page.waitForTimeout(120);
}

/**
 * How far each leaf has folded aside (share of its half), read from the two
 * movers' transforms: left moves −x, right +x.
 * @param {import("@playwright/test").Page} page
 * @param {string} block
 */
const leaves = (page, block) =>
  page.$$eval(
    `[data-block="${block}"] [data-plate="P2"] > g > g`,
    (gs, half) =>
      gs.map((g) => {
        const m = new DOMMatrixReadOnly(getComputedStyle(g).transform);
        return Math.round((m.e / half) * 100) / 100 + 0;
      }),
    HALF_W,
  );

/** @param {import("@playwright/test").Page} page */
const landings = (page) =>
  page.$$eval("[data-block]", (els) =>
    Object.fromEntries(els.map((b) => [b.getAttribute("data-block"), Math.round(((b.getBoundingClientRect().top + scrollY) / innerHeight) * 100) / 100])),
  );

test.describe("traditional profile walk", () => {
  test.skip(({ browserName }) => browserName !== "chromium", "Chrome has scroll-driven animations");

  test("lands in the traditional order: register first, rail-b, the tailor's table, rail-a", async ({ page }, info) => {
    test.skip(info.project.name === "phone-nojs", "same CSS layout as phone");
    await page.goto(TANA);
    // tana-bana has no detail stills, so B5b drops (as on closet-nepal)
    expect(await landings(page)).toEqual({ street: 0, door: 0.45, index: 1.65, "rail-0": 2.45, atelier: 3.65, "rail-1": 4.45, roof: 5.65, loop: 7.85 });
    const stations = await page.$$eval("[data-block][data-station]", (els) => els.map((b) => b.getAttribute("data-station")));
    expect(stations).toEqual(["door", "rail-b", "rail-a"]);
    await expect(page.locator('[data-block="street"]')).toHaveAttribute("data-threshold", "fold");
    await expect(page.locator('[data-block="atelier"]')).toHaveAttribute("data-recipe", "offset-5-7");
  });

  test("open at noon: the doors rest 15% folded and are fully aside by 0.40 screen", async ({ page }, info) => {
    test.skip(info.project.name === "phone-nojs", "the clock script is JS");
    await page.clock.setFixedTime(NOON);
    await page.goto(TANA);
    await expect(page.locator("html")).toHaveAttribute("data-shop", "open");
    await expect.poll(() => leaves(page, "street")).toEqual([-0.15, 0.15]);
    const vh = page.viewportSize()?.height ?? 0;
    await scrollExact(page, 0.2 * vh);
    const mid = await leaves(page, "street");
    expect(mid[0]).toBeCloseTo(-(0.15 + 0.85 * 0.5), 1);
    expect(mid[1]).toBeCloseTo(0.15 + 0.85 * 0.5, 1);
    await scrollExact(page, 0.4 * vh);
    await expect.poll(() => leaves(page, "street")).toEqual([-1, 1]);
    await expect(page.getByText(/^Open since /).filter({ visible: true }).first()).toBeVisible();
  });

  test("21:00: closed, the doors rest shut and open by 0.30 screen", async ({ page }, info) => {
    test.skip(info.project.name === "phone-nojs", "the clock script is JS");
    await page.clock.setFixedTime(NINE_PM);
    await page.goto(TANA);
    await expect(page.locator("html")).toHaveAttribute("data-shop", "closed");
    await expect.poll(() => leaves(page, "street")).toEqual([0, 0]);
    await scrollExact(page, 0.3 * (page.viewportSize()?.height ?? 0));
    await expect.poll(() => leaves(page, "street")).toEqual([-1, 1]);
  });

  test("the tailor's table is a cut: no garment, no price, no buy controls", async ({ page }, info) => {
    test.skip(info.project.name !== "phone", "one viewport is enough");
    await page.goto(TANA);
    const cut = page.locator('[data-block="atelier"]');
    await expect(cut).not.toHaveAttribute("data-station");
    await expect(cut.locator("[data-garment], form, [data-price]")).toHaveCount(0);
    await expect(cut.getByRole("heading", { name: "Cut and sewn in Kathmandu." })).toBeAttached();
    await expect(cut.locator('[data-plate="P7"]')).toHaveCount(1);
  });

  test("the rail-b station keeps the phone contract (garment 44–598, dock on screen)", async ({ page }, info) => {
    test.skip(info.project.name !== "phone", "phone contract");
    await page.goto(TANA);
    const top = (await landings(page))["rail-0"] * 780;
    await scrollExact(page, top);
    const root = page.locator('[data-block="rail-0"]');
    const g = await root.locator("[data-garment]").boundingBox();
    expect(Math.round(g?.y ?? 0)).toBe(44);
    expect(Math.round((g?.y ?? 0) + (g?.height ?? 0))).toBe(598);
    const dock = root.locator("form[aria-label^='Buy']");
    const d = await dock.boundingBox();
    expect(Math.round(d?.y ?? 0)).toBe(598);
    const add = await dock.getByRole("button", { name: "Add to Bag" }).boundingBox();
    expect((add?.y ?? 0) + (add?.height ?? 0)).toBeLessThanOrEqual(780.5);
  });
});

test("reduced motion: the doors never move with scroll; they cross-fade open", async ({ browser }, info) => {
  test.skip(info.project.name !== "phone", "one viewport is enough");
  const ctx = await browser.newContext({ viewport: { width: 390, height: 780 }, reducedMotion: "reduce" });
  const page = await ctx.newPage();
  await page.clock.setFixedTime(NOON);
  await page.goto(TANA);
  await expect(page.locator("html")).toHaveAttribute("data-engine", "t0");
  await expect.poll(() => leaves(page, "street")).toEqual([-0.15, 0.15]);
  await scrollExact(page, 0.2 * 780);
  await page.waitForTimeout(300);
  expect(await leaves(page, "street")).toEqual([-0.15, 0.15]); // no motion
  await scrollExact(page, 0.42 * 780);
  await expect(page.locator('[data-block="street"]')).toHaveAttribute("data-open", "");
  await expect
    .poll(() => page.$$eval('[data-block="street"] [data-plate="P2"] > g > g', (gs) => gs.map((g) => getComputedStyle(g).opacity)))
    .toEqual(["0", "0"]);
  await ctx.close();
});

test("no JS: the doors rest shut (open/closed unknown) and every station still sells", async ({ page }, info) => {
  test.skip(info.project.name !== "phone-nojs", "no JS");
  await page.goto(TANA);
  expect(await leaves(page, "street")).toEqual([0, 0]);
  await expect(page.locator("form[aria-label^='Buy']")).toHaveCount(3);
  await expect(page.getByRole("button", { name: /Order on WhatsApp/ }).first()).toBeAttached();
});

test("stations on a textile store are soft-lit", async ({ page }, info) => {
  test.skip(info.project.name !== "desktop", "once");
  await page.goto(TANA);
  const lights = await page.$$eval("section[data-light]", (els) => [...new Set(els.map((e) => e.getAttribute("data-light")))]);
  expect(lights).toEqual(["soft 0.8 / 25°"]);
});

test("footer and nav: colophon → branches → rooms → legal; warmer nav phrasing", async ({ page }, info) => {
  test.skip(info.project.name === "phone-nojs", "same markup");
  await page.goto(TANA);
  const footer = page.locator("footer");
  await expect(footer.getByText("Woven in Tehrathum, sewn in Kathmandu.")).toBeVisible();
  const order = await footer.evaluate((f) =>
    [...f.children].map((el) => el.getAttribute("aria-label") ?? el.getAttribute("aria-labelledby") ?? el.tagName.toLowerCase()),
  );
  expect(order).toEqual(["p", "branches-title", "Rooms", "legal-title", "p"]); // last: the demo-store line (ADR 0018)
  await expect(footer.locator('section[aria-labelledby="branches-title"] li')).toHaveCount(2);
  await expect(footer.getByRole("link", { name: /^Directions/ })).toHaveCount(2);
  await expect(footer.getByRole("navigation", { name: "Rooms" }).getByRole("link", { name: /Tailor/ })).toHaveAttribute("href", "/atelier");
  const nav = page.getByRole("navigation", { name: "Shop" });
  await expect(nav.getByRole("link", { name: /^The collection \d+$/ })).toBeVisible();
  await expect(nav.getByRole("link", { name: "Visit us" })).toBeVisible();
  await expect(nav.getByRole("link", { name: /^Your bag/ })).toBeVisible();
});

test("streetwear footer is rooms → legal and its nav stays plain", async ({ page }, info) => {
  test.skip(info.project.name !== "desktop", "once");
  await page.goto("/");
  const order = await page.locator("footer").evaluate((f) =>
    [...f.children].map((el) => el.getAttribute("aria-label") ?? el.getAttribute("aria-labelledby") ?? el.tagName.toLowerCase()),
  );
  expect(order).toEqual(["Rooms", "legal-title", "p"]); // last: the demo-store line (ADR 0018)
  await expect(page.getByRole("navigation", { name: "Shop" }).getByRole("link", { name: "Visit", exact: true })).toBeVisible();
});

test("/atelier: the tailor's room for atelier stores, a 404 for everyone else", async ({ page, request }, info) => {
  test.skip(info.project.name !== "desktop", "once");
  expect((await request.get("/atelier")).status()).toBe(404); // closet-nepal: atelier off
  const res = await page.goto(`${TANA}/atelier`);
  expect(res?.status()).toBe(200);
  await expect(page.getByRole("heading", { level: 1, name: "Cut and sewn in Kathmandu." })).toBeVisible();
  await expect(page.locator('[data-plate="P7"]')).toHaveCount(1);
  await expect(page.locator("main [data-garment], main form")).toHaveCount(0);
});

for (const route of ["/", "/atelier"]) {
  test(`axe: tana-bana ${route}`, async ({ page }, info) => {
    test.skip(info.project.name === "phone-nojs", "axe runs in the page, so it needs JS");
    await page.goto(`${TANA}${route}`);
    const { violations } = await new AxeBuilder({ page }).withTags(["wcag2a", "wcag2aa", "wcag21a", "wcag21aa"]).analyze();
    expect(violations.map((v) => `${v.id}: ${v.nodes.map((n) => n.target.join(" ")).join(", ")}`)).toEqual([]);
  });
}

test("demo store: sample photos on stations, a demo line on every page, credits for every photo (ADR 0018)", async ({ page }, info) => {
  test.skip(info.project.name !== "desktop", "once");
  await page.goto("/");
  const door = page.locator('[data-block="door"] [data-garment-img]');
  await expect(door).toHaveAttribute("src", "/assets/samples/hang/leather-biker-jacket.webp");
  await expect(door).toHaveAttribute("alt", /sample photo/);
  await expect(page.locator("footer [data-demo]")).toContainText("Demo store");
  await page.goto("/credits");
  await expect(page.getByRole("heading", { level: 1, name: "Photo credits" })).toBeVisible();
  await expect(page.locator("main li")).toHaveCount(57); // 33 hung and 15 standing cut-outs, 7 people + 2 film stills
  // the two film stills (ADR 0019) are credited as films
  await expect(page.locator("main li", { hasText: "Camel overcoat" })).toContainText("film by");
  await expect(page.locator("main li", { hasText: "Tiered maxi dress" })).toContainText("film by");
  await expect(page.getByText(/not connected with this shop/)).toBeVisible();
  await page.goto(`${TANA}/credits`);
  await expect(page.locator("main li")).toHaveCount(6);
});
