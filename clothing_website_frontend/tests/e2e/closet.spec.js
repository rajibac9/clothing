// The closet a Rack home opens with when the shop has no photos of people in its clothes
// (ADR 0041, 0042), and the store's name at both ends of the page (:3132, the build as shipped).
import AxeBuilder from "@axe-core/playwright";
import { expect, test } from "@playwright/test";

const HOME = "http://localhost:3132/";
/** The demo's home as such a shop gets it. */
const CLOSET = `${HOME}rack`;
/** @param {import("@playwright/test").Page} page */
const closet = (page) => page.locator("[data-closet]");
/** @param {import("@playwright/test").Page} page */
const tag = (page) => closet(page).locator("[data-tag][data-on]");
/** @param {import("@playwright/test").Page} page */
async function open(page) {
  await page.goto(CLOSET);
  await expect(closet(page)).toHaveAttribute("data-live", "");
}

test("the first screen: the name, the closet, a garment with its price, and the way to all of them", async ({ page }) => {
  await page.goto(CLOSET);
  const h1 = page.getByRole("heading", { level: 1 });
  await expect(h1).toHaveText("Closet Nepal");
  await expect(h1).toHaveCount(1);
  for (const word of await h1.locator("span").all()) await expect(word).toBeInViewport({ ratio: 0.98 });
  await expect(tag(page)).toContainText("Leather biker jacket");
  // nothing stands on the name
  const clear = await closet(page).evaluate((el) => {
    const boxes = (/** @type {string} */ q) => [...el.querySelectorAll(q)].map((x) => x.getBoundingClientRect()).filter((r) => r.width);
    return boxes("h1 span").every((a) => boxes("a:not([data-hung]):not([aria-label]), button, [data-tag][data-on]").every((b) => b.right <= a.left || b.left >= a.right || b.top >= a.bottom - a.height * 0.2 || b.bottom <= a.top));
  });
  expect(clear).toBe(true);
  await expect(tag(page)).toContainText(/NPR 16,500/);
  await expect(tag(page).getByRole("link")).toBeInViewport({ ratio: 1 });
  const go = closet(page).getByRole("link", { name: "Shop the closet" });
  await expect(go).toBeInViewport({ ratio: 1 });
  expect((await go.boundingBox())?.height).toBeGreaterThanOrEqual(44);
  // real photos only: nothing on a hanger is drawn (law 7)
  await expect.poll(() => closet(page).locator("[data-hung] img").evaluateAll((all) => all.filter((i) => /** @type {HTMLImageElement} */ (i).naturalWidth > 100).length)).toBe(7);
  expect(await page.evaluate(() => document.documentElement.scrollWidth - innerWidth)).toBeLessThanOrEqual(0);
});

test("the arrows, the keys and a drag bring the next garment; a click on it opens its page", async ({ page }, info) => {
  test.skip(info.project.name === "phone-nojs", "needs JS");
  await open(page);
  await closet(page).getByRole("button", { name: "Next garment" }).click();
  await expect(tag(page)).toContainText("02 / 07");
  await closet(page).getByRole("button", { name: "Previous garment" }).click();
  await expect(tag(page)).toContainText("01 / 07");
  await closet(page).locator("[data-hung][data-on]").focus();
  await page.keyboard.press("ArrowRight");
  await expect(tag(page)).toContainText("02 / 07");
  await page.waitForTimeout(1200);
  const box = await closet(page).locator("[data-stage3d]").boundingBox();
  if (!box) throw new Error("no closet");
  const [x, y] = [box.x + box.width / 2, box.y + box.height * 0.5];
  await page.mouse.move(x, y);
  await page.mouse.down();
  await page.mouse.move(x - box.width * 0.2, y + 3, { steps: 10 });
  await page.mouse.up();
  await expect(tag(page)).not.toContainText("02 / 07");
  await expect(page).toHaveURL(CLOSET); // a drag opens nothing
  await page.waitForTimeout(1200);
  const front = closet(page).locator("[data-hung][data-on]");
  const href = await front.getAttribute("href");
  const f = await front.boundingBox();
  if (!f) throw new Error("no garment");
  await page.mouse.click(f.x + f.width / 2, f.y + f.height * 0.45);
  await expect(page).toHaveURL(new RegExp(`${href}$`));
});

test("with a GPU it is drawn lit, stays lit as you turn the clothes, and nothing goes wrong", async ({ page }, info) => {
  test.skip(info.project.name !== "desktop", "one device is enough");
  // the test browser draws WebGL in software, which the closet rightly refuses
  await page.addInitScript(() => {
    const real = HTMLCanvasElement.prototype.getContext;
    // @ts-expect-error -- a test shim over an overloaded method
    HTMLCanvasElement.prototype.getContext = function (kind, o) {
      return real.call(this, kind, o && { ...o, failIfMajorPerformanceCaveat: false });
    };
  });
  /** @type {string[]} */
  const errors = [];
  page.on("pageerror", (e) => errors.push(e.message));
  page.on("console", (m) => m.type() === "error" && errors.push(m.text()));
  await open(page);
  await expect(closet(page)).toHaveAttribute("data-lit", "", { timeout: 30_000 });
  await closet(page).getByRole("button", { name: "Next garment" }).click();
  await expect(tag(page)).toContainText("02 / 07");
  await expect(closet(page)).toHaveAttribute("data-lit", "");
  // leaving the page gives the GPU back
  await page.getByRole("contentinfo").getByRole("link", { name: "Try it on in the shop" }).click();
  await expect(page).toHaveURL(`${HOME}visit`);
  await expect(page.locator("canvas")).toHaveCount(0);
  expect(errors).toEqual([]);
});

test("reduced motion: the doors already stand open and the next garment is simply there", async ({ page }, info) => {
  test.skip(info.project.name !== "desktop", "one device is enough");
  await page.emulateMedia({ reducedMotion: "reduce" });
  await open(page);
  expect(await closet(page).locator("[data-door]").evaluateAll((d) => d.map((x) => x.getAnimations().length))).toEqual([0, 0]);
  await closet(page).getByRole("button", { name: "Next garment" }).click();
  await page.evaluate(() => new Promise((r) => requestAnimationFrame(() => requestAnimationFrame(r))));
  const at = await closet(page).locator("[data-hung][data-on]").evaluate((el) => [Number(el.style.getPropertyValue("--x")), el.style.getPropertyValue("--swing")]);
  expect(at).toEqual([0, "0.00deg"]);
});

test("the footer: an empty hanger for each kind leads to its page, and the name fits the page", async ({ page }) => {
  await page.goto(`${HOME}visit`);
  const foot = page.locator("[data-rack-footer]");
  await expect(foot.getByRole("navigation", { name: "Something for every hanger" }).getByRole("link")).toHaveCount(9);
  const fits = await foot.locator("p", { hasText: /^Closet Nepal$/ }).evaluate((p) => {
    const r = document.createRange();
    r.selectNodeContents(p);
    return r.getBoundingClientRect().width / p.clientWidth;
  });
  expect(fits).toBeGreaterThan(0.85);
  expect(fits).toBeLessThanOrEqual(1);
  await foot.getByRole("link", { name: /^Shirts/ }).click();
  await expect(page).toHaveURL(`${HOME}shop/shirts`);
  await expect(page.getByRole("heading", { level: 1, name: "Shirts" })).toBeVisible();
});

test("the home passes axe with the closet open", async ({ page }, info) => {
  test.skip(info.project.name === "phone-nojs", "needs JS");
  await open(page);
  await page.waitForTimeout(1800); // the doors
  const axe = await new AxeBuilder({ page }).include("[data-closet]").include("[data-bar]").include("[data-rack-footer]").analyze();
  expect(axe.violations.map((v) => `${v.id}: ${v.nodes.map((x) => x.target).join(" ")}`)).toEqual([]);
});
