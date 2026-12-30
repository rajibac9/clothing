// You move, the clothes answer (ADR 0026; :3132, the build as shipped): rails
// arrive as you scroll, the kinds and the bag stay within reach, a garment is
// alive on its own page and can be seen up close, and no page is a dead end.
import AxeBuilder from "@axe-core/playwright";
import { expect, test } from "@playwright/test";

const HOME = "http://localhost:3132/";
/** @param {import("@playwright/test").Page} page @param {string} id */
const front = (page, id) => page.locator(`#${id} li[data-on] [data-hang]`);
/** @param {import("@playwright/test").Locator} l @param {string} v */
const css = (l, v) => l.evaluate((el, name) => Number(getComputedStyle(el).getPropertyValue(name)), v);

test("a rail comes forward as you reach it, is at rest when you do, and page scroll stays the page's", async ({ page }, info) => {
  test.skip(info.project.name === "phone-nojs", "needs JS");
  await page.goto(HOME);
  const h = front(page, "hoodies");
  const top = await page.locator("#hoodies").evaluate((el) => el.getBoundingClientRect().top + scrollY);
  await page.evaluate((y) => scrollTo(0, y - innerHeight * 0.8), top);
  await expect.poll(() => css(h, "--s")).toBeLessThan(0.75);
  await page.evaluate((y) => scrollTo(0, y - 44), top);
  await expect.poll(() => css(h, "--s")).toBeGreaterThan(0.999);
  // cloth takes 3 to 5.5 s to hang quite still, and its numbers reach the page only then
  await expect.poll(async () => Math.abs(await css(h, "--pitch")), { timeout: 15_000 }).toBeLessThan(0.1);
  expect(await page.evaluate(() => scrollY)).toBeCloseTo(top - 44, -1);
});

test("the kinds stay on top, mark where you are, and carry the bag", async ({ page }, info) => {
  test.skip(info.project.name === "phone-nojs", "needs JS");
  await page.goto(HOME);
  const nav = page.getByRole("navigation", { name: "Kinds of clothes" });
  await expect(nav.locator("a[href='/bag']")).toBeHidden();
  await nav.getByRole("link", { name: "Shirts" }).click();
  await expect(nav.getByRole("link", { name: "Shirts" })).toHaveAttribute("aria-current", "true");
  // its marker is drawn inside the row: a scrolling row clips whatever hangs below it
  expect(await nav.locator("[data-row]").evaluate((row) => row.scrollHeight - row.clientHeight)).toBe(0);
  await expect(nav).toBeInViewport({ ratio: 1 });
  await expect(nav.locator("a[href='/bag']")).toBeVisible();
  // the rail stops under the nav, not behind it
  const [n, r] = await Promise.all([nav.boundingBox(), page.locator("#shirts").boundingBox()]);
  await expect.poll(async () => Math.round((await page.locator("#shirts").boundingBox())?.y ?? -1)).toBe(Math.round((n?.y ?? 0) + (n?.height ?? 0)));
  expect(r).not.toBeNull();
  await expect(page).toHaveURL(HOME); // no "#" (ADR 0043)
  // at the foot of the page you are at no rail
  await page.evaluate(() => scrollTo(0, document.body.scrollHeight));
  await expect(nav.locator("[aria-current]")).toHaveCount(0);
});

test("look closer: a click, the button, Escape and the arrow keys; buying still works up close", async ({ page }, info) => {
  test.skip(info.project.name === "phone-nojs", "needs JS");
  // without WebGL the photo itself comes closer, which can be measured
  await page.addInitScript(() => {
    const real = HTMLCanvasElement.prototype.getContext;
    // @ts-expect-error -- a test shim over an overloaded method
    HTMLCanvasElement.prototype.getContext = function (kind, o) {
      return kind === "webgl2" ? null : real.call(this, kind, o);
    };
  });
  await page.goto(`${HOME}piece/satin-bomber`);
  const button = page.getByRole("button", { name: /^Look closer/ });
  await expect(button).toBeVisible();
  expect((await button.boundingBox())?.height).toBeGreaterThanOrEqual(44);
  const img = page.locator("[data-garment-img]").first();
  const width = async () => (await img.boundingBox())?.width ?? 0;
  const before = await width();
  await button.click();
  const back = page.getByRole("button", { name: /^Step back/ });
  await expect(back).toHaveAttribute("aria-pressed", "true");
  await expect.poll(width).toBeGreaterThan(before * 2);
  expect(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth)).toBe(true);
  await page.keyboard.press("ArrowDown");
  await page.locator("input[data-size='M']").check({ force: true });
  await page.getByRole("button", { name: "Add to Bag" }).click();
  await expect(page.getByRole("link", { name: "Bag 1 piece" })).toBeVisible();
  await page.keyboard.press("Escape");
  await expect.poll(width).toBeLessThan(before * 1.02);
  const box = await img.boundingBox();
  if (!box) throw new Error("no garment");
  await page.mouse.click(box.x + box.width / 2, box.y + box.height * 0.4);
  await expect(back).toBeVisible();
});

test("with a GPU the garment is cloth on its own page, up close too, and nothing goes wrong", async ({ page }, info) => {
  test.skip(info.project.name !== "desktop", "one device is enough");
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
  // asked for as an <img> would, or the resizer sends uploads as JPEG: a black box round the garment
  const asked = page.waitForRequest((r) => r.resourceType() === "fetch" && r.url().endsWith(".webp"));
  await page.goto(`${HOME}piece/satin-bomber`);
  expect((await asked).headers().accept).toContain("image/webp");
  const station = page.locator("[data-station]").first();
  await expect(station).toHaveAttribute("data-cloth", "");
  /** Share of the stage that is garment. */
  const cloth = () =>
    station.locator("canvas[data-stage]").evaluate((/** @type {HTMLCanvasElement} */ c) => {
      const x = /** @type {CanvasRenderingContext2D} */ (Object.assign(document.createElement("canvas"), { width: 60, height: 40 }).getContext("2d"));
      x.drawImage(c, 0, 0, 60, 40);
      return [...x.getImageData(0, 0, 60, 40).data].filter((v, i) => i % 4 === 3 && v > 220).length / 2400;
    });
  await expect.poll(cloth).toBeGreaterThan(0.1);
  const before = await cloth();
  await page.getByRole("button", { name: /^Look closer/ }).click();
  await expect.poll(cloth).toBeGreaterThan(before * 1.7);
  expect(errors).toEqual([]);
});

test("reduced motion: closer is instant, nothing glides or swings", async ({ page }, info) => {
  test.skip(info.project.name !== "desktop", "one device is enough");
  await page.emulateMedia({ reducedMotion: "reduce" });
  await page.goto(`${HOME}piece/satin-bomber`);
  await page.getByRole("button", { name: /^Look closer/ }).click();
  await page.evaluate(() => new Promise((r) => requestAnimationFrame(() => requestAnimationFrame(r))));
  expect(await page.locator("[data-garment]").first().evaluate((el) => el.style.transform)).toBe("scale(2.2)");
  await page.goto(HOME);
  await page.evaluate(() => document.querySelector("#hoodies")?.scrollIntoView({ block: "end" }));
  await page.waitForTimeout(200);
  expect(await css(front(page, "hoodies"), "--s")).toBe(1);
  expect(await css(front(page, "hoodies"), "--pitch")).toBe(0);
});

test("a piece page ends with the rest of its rail, with or without JavaScript", async ({ page }) => {
  await page.goto(`${HOME}piece/satin-bomber`);
  const same = page.getByRole("region", { name: "Also on this rail" });
  await expect(same.getByRole("listitem")).toHaveCount(4);
  await expect(same.locator("a[href='/piece/satin-bomber']")).toHaveCount(0);
  await expect(same.getByRole("link", { name: "All jackets" })).toHaveAttribute("href", "/shop/jackets");
  await same.scrollIntoViewIfNeeded();
  await same.getByRole("link", { name: /Flannel check jacket/ }).click();
  await expect(page).toHaveURL(/piece\/flannel-check-jacket$/);
  await expect(page.getByRole("heading", { level: 1, name: /Flannel check jacket/ })).toBeVisible();
});

test("from the rail to the piece and back: the rail is where you left it", async ({ page }, info) => {
  test.skip(info.project.name === "phone-nojs", "needs JS");
  /** @type {string[]} */
  const errors = [];
  page.on("pageerror", (e) => errors.push(e.message));
  page.on("console", (m) => m.type() === "error" && errors.push(`${m.text()} ${m.location().url}`));
  await page.goto(HOME);
  await expect(page.locator("#jackets")).toHaveAttribute("data-live", ""); // its motion loads after the page
  await page.locator("#jackets").evaluate((el) => el.scrollIntoView({ block: "start", behavior: "instant" })); // below the closet
  await front(page, "jackets").focus();
  await page.keyboard.press("ArrowRight");
  await expect(page.locator("#jackets li[data-on] [data-tag]")).toContainText("02 / 05");
  await page.waitForTimeout(900);
  await front(page, "jackets").focus();
  await page.keyboard.press("Enter");
  await expect(page).toHaveURL(/piece\/satin-bomber$/);
  await page.goBack();
  await expect(page).toHaveURL(HOME);
  const shown = page.locator("#jackets li[data-on]");
  await expect(shown).toHaveCount(1);
  // the tag and the garment in front are the same piece
  await expect.poll(() => css(front(page, "jackets"), "--s")).toBeGreaterThan(0.999);
  await expect(front(page, "jackets")).toBeVisible();
  expect(errors).toEqual([]);
});

test("the new parts pass axe on the piece page", async ({ page }, info) => {
  test.skip(info.project.name === "phone-nojs", "needs JS");
  await page.goto(`${HOME}piece/loopback-hoodie`);
  await expect(page.getByRole("button", { name: /^Look closer/ })).toBeVisible();
  const axe = await new AxeBuilder({ page }).analyze();
  expect(axe.violations.map((v) => `${v.id}: ${v.nodes.map((x) => x.target).join(" ")}`)).toEqual([]);
});
