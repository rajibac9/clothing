// The Rack as closet-nepal's home (ADR 0022–0024; :3132, the build as shipped):
// one rail per kind of garment, hung with cut-out photos, bought from the wall
// beside it; stepped by drag, keys and knots, never in the way of page scroll;
// real cloth where there is a GPU, the same rail in CSS where there isn't;
// flat and shoppable without JS.
import AxeBuilder from "@axe-core/playwright";
import { expect, test } from "@playwright/test";

const HOME = "http://localhost:3132/";
/** Pieces on the rails; those with no cut-out yet are on their kind's own page (shop-pages.spec.js). */
const HUNG = 33;
/** What can't hang: 7 shoes on the wheel (orbit.spec.js), 8 things on the table (table.spec.js). */
const STANDING = 15;
/** @param {import("@playwright/test").Page} page @param {string} id */
const rail = (page, id) => page.locator(`#${id}[data-rack]`);
/** @param {import("@playwright/test").Page} page @param {string} id */
const tag = (page, id) => rail(page, id).locator("li[data-on] [data-tag]");
/** @param {import("@playwright/test").Page} page */
async function open(page) {
  await page.goto(HOME);
  // the closet is the first screen (closet.spec.js); the rails follow it
  await rail(page, "jackets").evaluate((el) => el.scrollIntoView({ block: "start", behavior: "instant" }));
  await expect(rail(page, "jackets")).toHaveAttribute("data-live", "");
}

test("each kind hangs on its own rail, the whole catalogue once", async ({ request }, info) => {
  test.skip(info.project.name !== "desktop", "once");
  const html = await (await request.get(HOME)).text();
  const ids = [...html.matchAll(/<section id="([a-z]+)"[^>]*data-rack/g)].map((m) => m[1]);
  expect(ids).toEqual(["jackets", "hoodies", "tees", "shirts", "trousers", "tailoring", "dresses"]);
  const slugs = [...html.matchAll(/data-piece="([a-z0-9-]+)"/g)].map((m) => m[1]);
  expect(slugs).toHaveLength(HUNG + STANDING);
  expect(new Set(slugs).size).toBe(HUNG + STANDING);
  // every piece is a real photo, and nothing is drawn
  expect(html.match(/data-(?:cloth|shoe)-photo="true"/g)).toHaveLength(HUNG + STANDING);
  for (const [kind, n] of /** @type {const} */ ([["jackets", 6], ["shirts", 7], ["coats", 10]])) expect(html).toMatch(new RegExp(`aria-label="See all ${n} [^"]+"[^>]*href="/shop/${kind}"`));
});

test("the photo in front is fetched at the size it is shown, no larger and no smaller", async ({ page }, info) => {
  test.skip(info.project.name === "phone-nojs", "the same photo");
  await open(page);
  const m = await rail(page, "jackets").locator("li[data-on] img[data-cloth-photo]").evaluate(async (/** @type {HTMLImageElement} */ i) => {
    await i.decode();
    const need = i.offsetWidth * devicePixelRatio;
    return { need, got: /-600\./.test(i.currentSrc) ? 600 : 1200 };
  });
  expect(m.got).toBeGreaterThanOrEqual(Math.min(1200, m.need) - 1);
  if (m.need <= 590) expect(m.got).toBe(600);
});

test("with a GPU the rail hangs as real cloth, moves with the rail, and leaves when it is off screen", async ({ page }, info) => {
  test.skip(info.project.name !== "desktop", "one device is enough");
  // the test browser draws WebGL in software, which the rack rightly refuses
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
  await open(page);
  const j = rail(page, "jackets");
  await expect(j).toHaveAttribute("data-cloth", "");
  const painted = () =>
    j.locator("canvas[data-stage]").evaluate((/** @type {HTMLCanvasElement} */ c) => {
      const small = document.createElement("canvas");
      small.width = small.height = 40;
      const x = /** @type {CanvasRenderingContext2D} */ (small.getContext("2d"));
      x.drawImage(c, 0, 0, 40, 40);
      return [...x.getImageData(0, 0, 40, 40).data].filter((v, i) => i % 4 === 3 && v > 200).length;
    });
  expect(await painted()).toBeGreaterThan(60);
  await j.locator("[data-hang]").first().focus();
  await page.keyboard.press("ArrowRight");
  await expect(tag(page, "jackets")).toContainText("02 / 05");
  expect(await painted()).toBeGreaterThan(60);
  await page.evaluate(() => scrollTo(0, document.documentElement.scrollHeight));
  await expect(j).not.toHaveAttribute("data-cloth", "");
  await expect(j.locator("canvas")).toHaveCount(0);
  expect(errors).toEqual([]);
});

test("without JS: every rail is flat and every piece can be ordered", async ({ page }, info) => {
  test.skip(info.project.name !== "phone-nojs", "the no-JS result");
  await page.goto(HOME);
  const forms = page.locator("[data-rack] form[action^='https://wa.me/']");
  await expect(forms).toHaveCount(HUNG);
  for (const f of await forms.all()) await expect(f).toBeVisible();
  await expect(page.locator("[data-controls]").first()).toBeHidden();
  expect(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth)).toBe(true);
});

test("a rail's screen sells: garment, price, sizes, Add to Bag, WhatsApp; the bag receives it", async ({ page }, info) => {
  test.skip(info.project.name === "phone-nojs", "needs JS");
  await open(page);
  const t = tag(page, "jackets");
  await expect(t).toHaveCount(1);
  await expect(t).toContainText(/NPR [\d,]+/);
  const add = t.getByRole("button", { name: "Add to Bag" });
  await expect(add).toBeInViewport({ ratio: 1 });
  await expect(t.getByRole("button", { name: "Order on WhatsApp" })).toBeInViewport({ ratio: 1 });
  expect((await add.boundingBox())?.height).toBeGreaterThanOrEqual(44);
  await t.locator("input[data-size='M']").check({ force: true });
  await add.click();
  await expect(page.getByRole("navigation", { name: "Kinds of clothes" }).getByRole("link", { name: "Bag 1 piece" })).toBeInViewport();
  await page.goto(`${HOME}bag`);
  await expect(page.locator("main")).toContainText("Leather biker jacket");
});

test("on every rail the shop is clear of its garment, inside its own rail, and readable", async ({ page }, info) => {
  test.skip(info.project.name === "phone-nojs", "needs JS");
  await page.emulateMedia({ reducedMotion: "reduce" });
  await open(page);
  for (const root of await page.locator("[data-rack]").all()) {
    await root.scrollIntoViewIfNeeded();
    const n = await root.locator("[data-knot]").count();
    for (let i = 0; i < n; i++) {
      await root.locator("[data-knot]").nth(i).click();
      await expect(root.locator("li").nth(i).locator("[data-tag]")).toBeVisible();
      await page.waitForTimeout(60);
      const m = await root.evaluate(async (el) => {
        const li = el.querySelector("li[data-on]");
        const card = li?.querySelector("[data-tag] > div")?.getBoundingClientRect();
        const img = /** @type {HTMLImageElement | null | undefined} */ (li?.querySelector("img[data-cloth-photo]"));
        if (!card || !img) return null;
        await img.decode();
        // where the cloth really is: the photo's own solid pixels
        const c = Object.assign(document.createElement("canvas"), { width: 120, height: 150 });
        const x = /** @type {CanvasRenderingContext2D} */ (c.getContext("2d"));
        x.drawImage(img, 0, 0, 120, 150);
        const a = x.getImageData(0, 0, 120, 150).data;
        const r = img.getBoundingClientRect();
        const cloth = [];
        for (let i = 0; i < 18000; i++) {
          if (a[i * 4 + 3] < 128) continue;
          const px = r.left + ((i % 120) / 120) * r.width;
          const py = r.top + (Math.floor(i / 120) / 150) * r.height;
          cloth.push({ left: px, right: px + r.width / 120, bottom: py + r.height / 150 });
        }
        const box = el.getBoundingClientRect();
        return {
          gap: Math.max(
            card.left - Math.max(...cloth.map((r) => r.right)),
            Math.min(...cloth.map((r) => r.left)) - card.right,
            card.top - Math.max(...cloth.map((r) => r.bottom)),
          ),
          inside: card.top >= box.top && card.bottom <= box.bottom && card.left >= 0 && card.right <= innerWidth,
        };
      });
      expect(m?.gap, `${await root.getAttribute("id")} ${i + 1}`).toBeGreaterThan(0);
      expect(m?.inside).toBe(true);
    }
  }
  const axe = await new AxeBuilder({ page }).analyze();
  expect(axe.violations.map((v) => `${v.id}: ${v.nodes.map((x) => x.target).join(" ")}`)).toEqual([]);
});

test("every other page reads well in the new colours", async ({ page }, info) => {
  test.skip(info.project.name === "phone-nojs", "needs JS");
  // a product page per side of the light, a collection, and the plain pages
  for (const path of ["piece/satin-bomber", "piece/loopback-hoodie", "piece/light-oxford-shirt", "collection/tailoring", "piece/royal-high-top", "collection/sports-shoes", "collection/bags-and-accessories", "bag", "visit"]) {
    await page.goto(HOME + path);
    const axe = await new AxeBuilder({ page }).withRules(["color-contrast"]).analyze();
    expect(axe.violations.flatMap((v) => v.nodes.map((x) => `${path} ${x.target}`))).toEqual([]);
    expect(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth)).toBe(true);
  }
});

test("keys, knots and arrows step a rail; the shop and the announcement follow; its neighbours stay put", async ({ page }, info) => {
  test.skip(info.project.name === "phone-nojs", "needs JS");
  await open(page);
  const j = rail(page, "jackets");
  await j.locator("[data-hang]").first().focus();
  await page.keyboard.press("ArrowRight");
  await expect(tag(page, "jackets")).toContainText("02 / 05");
  await expect(j.locator("li[data-on] [data-hang]")).toBeFocused();
  await expect(j.locator("[aria-live].visually-hidden")).toContainText("2 of 5");
  await page.keyboard.press("End");
  await expect(tag(page, "jackets")).toContainText("05 / 05");
  await expect(j.locator("[data-next]")).toBeDisabled();
  await j.locator("[data-knot]").nth(2).click();
  await expect(tag(page, "jackets")).toContainText("03 / 05");
  await j.locator("[data-prev]").click();
  await expect(tag(page, "jackets")).toContainText("02 / 05");
  await expect(tag(page, "hoodies")).toContainText("01 / 06");
});

test("dragging moves the rail the way it runs, without opening a piece; a click on the front one opens it", async ({ page }, info) => {
  test.skip(info.project.name === "phone-nojs", "needs JS");
  await open(page);
  // jackets run away to the right (drag left for the next), hoodies to the left (drag right)
  for (const [id, pull, at] of /** @type {const} */ ([["jackets", -1, 0.4], ["hoodies", 1, 0.6]])) {
    const r = rail(page, id);
    await r.evaluate((el) => el.scrollIntoView({ block: "start" }));
    await page.waitForTimeout(1200);
    const box = await r.boundingBox();
    if (!box) throw new Error("no rail");
    const x = box.x + box.width * at;
    const y = box.y + box.height * 0.3;
    await page.mouse.move(x, y);
    await page.mouse.down();
    await page.mouse.move(x + pull * box.width * 0.3, y + 4, { steps: 12 });
    await page.mouse.up();
    await expect(tag(page, id)).not.toContainText("01 /");
    await expect(page).toHaveURL(HOME);
    await expect(r).not.toHaveAttribute("data-dragging", "");
  }
  // the rail has stopped but the cloth still swings: what you click is already what you see
  await page.waitForTimeout(500);
  const front = rail(page, "hoodies").locator("li[data-on] [data-hang]");
  const href = await front.getAttribute("href");
  const f = await front.boundingBox();
  if (!f) throw new Error("no garment");
  await page.mouse.click(f.x + f.width / 2, f.y + f.height * 0.45);
  await expect(page).toHaveURL(new RegExp(`${href}$`));
});

test("a vertical swipe scrolls the page, a sideways one moves the rail", async ({ page }, info) => {
  test.skip(info.project.name !== "phone", "touch");
  await open(page);
  const cdp = await page.context().newCDPSession(page);
  // raw touches: Input.synthesizeScrollGesture scrolls nothing here, on any page
  const swipe = async (/** @type {number} */ dx, /** @type {number} */ dy) => {
    await cdp.send("Input.dispatchTouchEvent", { type: "touchStart", touchPoints: [{ x: 200, y: 350 }] });
    for (let i = 1; i <= 12; i++) {
      await cdp.send("Input.dispatchTouchEvent", { type: "touchMove", touchPoints: [{ x: 200 + (dx * i) / 12, y: 350 + (dy * i) / 12 }] });
      await page.waitForTimeout(16);
    }
    await cdp.send("Input.dispatchTouchEvent", { type: "touchEnd", touchPoints: [] });
  };
  const top = await page.evaluate(() => scrollY);
  await swipe(0, -220);
  await expect.poll(() => page.evaluate(() => scrollY)).toBeGreaterThan(top + 100);
  await expect(tag(page, "jackets")).toContainText("01 / 05");
  await page.evaluate((y) => scrollTo(0, y), top);
  await swipe(-150, 0);
  await expect(tag(page, "jackets")).not.toContainText("01 / 05");
});

test("reduced motion: the piece changes at once and nothing sways", async ({ page }, info) => {
  test.skip(info.project.name !== "desktop", "one device is enough");
  await page.emulateMedia({ reducedMotion: "reduce" });
  await open(page);
  await rail(page, "jackets").locator("[data-next]").click();
  await expect(tag(page, "jackets")).toContainText("02 / 05");
  await page.evaluate(() => new Promise((r) => requestAnimationFrame(() => requestAnimationFrame(r))));
  const at = await rail(page, "jackets").locator("li[data-on] [data-hang]").evaluate((el) => [el.style.getPropertyValue("--s"), Number(el.style.getPropertyValue("--sway"))]);
  expect(at).toEqual(["1", 0]);
});
