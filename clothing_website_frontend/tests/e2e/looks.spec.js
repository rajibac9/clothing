// The line of people Closet Nepal's home opens with (ADR 0042, 0044; :3132, the build as shipped).
import AxeBuilder from "@axe-core/playwright";
import { expect, test } from "@playwright/test";

const HOME = "http://localhost:3132/";
/** @param {import("@playwright/test").Page} page */
const line = (page) => page.locator("[data-looks]");
/** @param {import("@playwright/test").Page} page */
const tag = (page) => line(page).locator("[data-tag][data-on]");
/** @param {import("@playwright/test").Page} page @param {string} name */
const press = (page, name) => line(page).getByRole("button", { name }).click();
/** Open it and keep them where they are. @param {import("@playwright/test").Page} page */
async function open(page) {
  await page.goto(HOME);
  await expect(line(page)).toHaveAttribute("data-live", "");
}
/** The walk is over: whoever is in front stands there. @param {import("@playwright/test").Page} page */
const arrived = (page) => expect.poll(() => line(page).locator("[data-look][data-on]").evaluate((el) => Number(el.style.getPropertyValue("--x"))), { timeout: 15_000 }).toBe(0);
const tone = (/** @type {import("@playwright/test").Page} */ page) => page.evaluate(() => getComputedStyle(/** @type {Element} */ (document.querySelector("[data-bar]"))).backgroundColor);

test("the first screen: why, somebody in the clothes, what it is and costs, and the way to have it", async ({ page }) => {
  await page.emulateMedia({ reducedMotion: "reduce" }); // so nobody walks on while we look
  await page.goto(HOME);
  const h1 = page.getByRole("heading", { level: 1 });
  await expect(h1).toHaveText("Be the one they look at.");
  await expect(h1).toHaveCount(1);
  await expect(h1).toBeInViewport({ ratio: 1 });
  await expect(tag(page)).toContainText("Vinyl trench coat");
  await expect(tag(page)).toContainText(/NPR 14,500/);
  const go = line(page).getByRole("link", { name: "Make it yours: Vinyl trench coat" });
  await expect(go).toBeInViewport({ ratio: 1 });
  expect((await go.boundingBox())?.height).toBeGreaterThanOrEqual(44);
  const photos = line(page).locator("[data-look] img");
  await expect.poll(() => photos.evaluateAll((all) => all.filter((i) => /** @type {HTMLImageElement} */ (i).naturalWidth > 100).length)).toBe(7);
  // the one in front stands whole on the first screen
  await expect(line(page).locator("[data-look]").first()).toBeInViewport({ ratio: 0.99 });
  expect(await page.evaluate(() => document.documentElement.scrollWidth - innerWidth)).toBeLessThanOrEqual(0);
});

test("the arrows, a key, a drag and a click bring somebody to the front, and the room takes their colour", async ({ page }, info) => {
  test.skip(info.project.name === "phone-nojs", "needs JS");
  await open(page);
  const before = await tone(page);
  await press(page, "Next outfit");
  await expect(tag(page)).toContainText("Three-piece suit");
  await expect.poll(() => tone(page)).not.toBe(before);
  await press(page, "Previous outfit");
  await expect(tag(page)).toContainText("Vinyl trench coat");
  await line(page).locator("[data-look][data-on]").focus();
  await page.keyboard.press("ArrowRight");
  await expect(tag(page)).toContainText("Three-piece suit");
  await arrived(page);
  const box = await line(page).locator("[data-stage3d]").boundingBox();
  if (!box) throw new Error("no line");
  const [x, y] = [box.x + box.width / 2, box.y + box.height * 0.45];
  await page.mouse.move(x, y);
  await page.mouse.down();
  await page.mouse.move(x - box.width * 0.3, y + 3, { steps: 10 });
  await page.mouse.up();
  await expect(tag(page)).not.toContainText("Three-piece suit");
  await expect(page).toHaveURL(HOME); // a drag opens nothing
  await arrived(page);
  // somebody at the side comes to the front; the one in front opens what they wear
  const front = line(page).locator("[data-look][data-on]");
  const was = await front.getAttribute("href");
  const f = await front.boundingBox();
  if (!f) throw new Error("nobody");
  const at = await page.evaluate(([w, h, top, now]) => {
    for (let px = w - 6; px > w / 2; px -= 6) {
      const hit = document.elementFromPoint(px, top + h * 0.45)?.closest("[data-look]");
      if (hit && hit.getAttribute("href") !== now) return px;
    }
    return 0;
  }, /** @type {[number, number, number, any]} */ ([box.width, box.height, box.y, was]));
  expect(at).toBeGreaterThan(0);
  await page.mouse.click(at, box.y + box.height * 0.45);
  await expect(front).not.toHaveAttribute("href", was ?? "");
  await expect(page).toHaveURL(HOME);
  await arrived(page);
  const href = await front.getAttribute("href");
  await page.mouse.click(f.x + f.width / 2, f.y + f.height * 0.4);
  await expect(page).toHaveURL(new RegExp(`${href}$`));
});

test("each stays five seconds, then the next walks up, round after round", async ({ page }, info) => {
  test.skip(info.project.name !== "desktop", "one device is enough");
  test.slow(); // it is about waiting
  // timed in the page itself: a busy test machine is late to look
  await page.addInitScript(() => {
    /** @type {number[]} */
    const at = [];
    Object.assign(window, { changes: at });
    const watch = (/** @type {MutationRecord[]} */ all) => all.some((m) => /** @type {Element} */ (m.target).matches("[data-looks][data-live], [data-tag][data-on]")) && at.push(performance.now());
    document.addEventListener("DOMContentLoaded", () => new MutationObserver(watch).observe(document.body, { subtree: true, attributes: true, attributeFilter: ["data-live", "data-on"] }));
  });
  await open(page);
  await expect(tag(page)).toContainText("Tulip print dress", { timeout: 30_000 });
  const [live, second, third] = await page.evaluate(() => /** @type {any} */ (window).changes);
  expect(second - live).toBeGreaterThanOrEqual(4900);
  expect(third - second).toBeGreaterThanOrEqual(4900); // the walk up comes on top
  expect(third - second).toBeLessThan(9000);
});

test("coming back to the home, whoever stood in front still does, and the text says who", async ({ page }, info) => {
  test.skip(info.project.name === "phone-nojs", "needs JS");
  await open(page);
  await press(page, "Next outfit");
  await press(page, "Next outfit");
  await expect(tag(page)).toContainText("Tulip print dress");
  await arrived(page);
  await page.getByRole("contentinfo").getByRole("link", { name: "Your bag" }).click();
  await expect(page).toHaveURL(`${HOME}bag`);
  await page.goBack();
  await expect(line(page)).toHaveAttribute("data-live", "");
  const at = await line(page).evaluate((el) => {
    const inFront = [...el.querySelectorAll("[data-look]")].find((a) => Number(/** @type {HTMLElement} */ (a).style.getPropertyValue("--x")) === 0);
    return [inFront?.getAttribute("data-name"), el.querySelector("[data-tag][data-on] h2")?.textContent];
  });
  expect(at[0]).toBe(at[1]);
});

test("how many are left is the shop's stock this minute, and nothing is said when it isn't known", async ({ page }, info) => {
  test.skip(info.project.name !== "desktop", "one device is enough");
  await page.emulateMedia({ reducedMotion: "reduce" });
  const stock = await (await page.request.get(`${HOME}api/storefront/stock?piece=vinyl-trench-coat`)).json();
  const low = Object.values(stock.pieces["vinyl-trench-coat"].variants).find((v) => v.status === "low_stock");
  await open(page);
  await expect(tag(page)).toContainText(`only ${low.available} left`);
  await page.route("**/api/storefront/stock?*", (r) => r.abort());
  await open(page);
  await expect(tag(page)).toContainText("Sizes S–L");
  await expect(tag(page)).not.toContainText("left");
});

test("they walk up by themselves until you press stop, and again when you press play", async ({ page }, info) => {
  test.skip(info.project.name === "phone-nojs", "needs JS");
  await open(page);
  await expect(tag(page)).toContainText("Three-piece suit", { timeout: 15_000 });
  await press(page, "Stop the line");
  const where = await tag(page).textContent();
  await page.waitForTimeout(7000); // longer than anybody stays
  await expect(tag(page)).toHaveText(where ?? "");
  await press(page, "Let the line walk");
  await expect(tag(page)).not.toHaveText(where ?? "");
});

test("with a GPU it is drawn with depth, and leaving the page gives the GPU back", async ({ page }, info) => {
  test.skip(info.project.name !== "desktop", "one device is enough");
  // the test browser draws WebGL in software, which the scene rightly refuses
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
  await press(page, "Stop the line"); // drawn in software this takes longer than anybody stays
  await expect(line(page)).toHaveAttribute("data-lit", "", { timeout: 30_000 });
  const was = (await tag(page).locator("h2").textContent()) ?? "";
  await press(page, "Next outfit");
  await expect(tag(page)).not.toContainText(was);
  await expect(line(page)).toHaveAttribute("data-lit", "");
  await page.getByRole("contentinfo").getByRole("link", { name: "Your bag" }).click();
  await expect(page).toHaveURL(`${HOME}bag`);
  await expect(page.locator("canvas")).toHaveCount(0);
  // and the room's colour stays behind with the line
  expect(await page.locator("[data-bar]").evaluate((el) => el.style.getPropertyValue("--tone"))).toBe("");
  expect(errors).toEqual([]);
});

test("reduced motion: nobody walks; the next one is simply there", async ({ page }, info) => {
  test.skip(info.project.name !== "desktop", "one device is enough");
  await page.emulateMedia({ reducedMotion: "reduce" });
  await open(page);
  expect(await line(page).evaluate((el) => el.getAnimations({ subtree: true }).length)).toBe(0);
  await expect(line(page).getByRole("button", { name: /line/ })).toHaveCount(0); // nothing to stop
  await press(page, "Next outfit");
  await page.evaluate(() => new Promise((r) => requestAnimationFrame(() => requestAnimationFrame(r))));
  const at = await line(page).locator("[data-look][data-on]").evaluate((el) => ["--x", "--z", "--up"].map((k) => Number(el.style.getPropertyValue(k))));
  expect(at).toEqual([0, 0, 0]);
});

test("the home passes axe on every colour of the room", async ({ page }, info) => {
  test.skip(info.project.name === "phone-nojs", "needs JS");
  test.slow(); // seven rooms
  await page.emulateMedia({ reducedMotion: "reduce" });
  await open(page);
  for (let i = 0; i < 7; i++) {
    const axe = await new AxeBuilder({ page }).include("[data-looks]").include("[data-bar]").analyze();
    expect(axe.violations.map((v) => `${i + 1} ${v.id}: ${v.nodes.map((x) => x.target).join(" ")}`)).toEqual([]);
    await press(page, "Next outfit");
  }
});
