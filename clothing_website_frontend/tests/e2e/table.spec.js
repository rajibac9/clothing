// What can't hang stands (ADR 0030; :3132, the build as shipped): bags,
// hats and belts (shoes: orbit.spec.js) on a round table that turns under your finger and has no end,
// with the same shop beside it as every rail, and a flat shelf without JS.
import AxeBuilder from "@axe-core/playwright";
import { expect, test } from "@playwright/test";

const HOME = "http://localhost:3132/";
/** Drawn in software with six browsers at once, the table takes a while to set. */
const SET = { timeout: 20_000 };

/** @typedef {import("@playwright/test").Page} Page */

/** @param {Page} page @param {string} id */
const table = (page, id) => page.locator(`#${id}[data-table]`);
/** @param {Page} page @param {string} id */
const tag = (page, id) => table(page, id).locator("li[data-on] [data-tag]");

/** @param {Page} page @param {string} [id] */
async function open(page, id = "accessories") {
  await page.goto(`${HOME}#${id}`);
  await expect(table(page, id)).toHaveAttribute("data-live", "");
  await table(page, id).evaluate((el) => el.scrollIntoView({ block: "end" }));
}

/** @param {Page} page @param {boolean} on */
const webgl = (page, on) =>
  page.addInitScript((yes) => {
    const real = HTMLCanvasElement.prototype.getContext;
    // @ts-expect-error -- a test shim over an overloaded method
    HTMLCanvasElement.prototype.getContext = function (kind, o) {
      return kind === "webgl2" && !yes ? null : real.call(this, kind, o && { ...o, failIfMajorPerformanceCaveat: false });
    };
  }, on);

/** Share of a stage's canvas that is painted solid. @param {import("@playwright/test").Locator} root */
const painted = (root) =>
  root.locator("canvas[data-stage]").evaluate((/** @type {HTMLCanvasElement} */ c) => {
    const x = /** @type {CanvasRenderingContext2D} */ (Object.assign(document.createElement("canvas"), { width: 60, height: 40 }).getContext("2d"));
    x.drawImage(c, 0, 0, 60, 40);
    return [...x.getImageData(0, 0, 60, 40).data].filter((v, i) => i % 4 === 3 && v > 220).length / 2400;
  });

/** @param {Page} page */
function listen(page) {
  /** @type {string[]} */
  const errors = [];
  page.on("pageerror", (e) => errors.push(e.message));
  page.on("console", (m) => m.type() === "error" && errors.push(m.text()));
  return errors;
}

test("shoes get the wheel, bags and hats the table, after the rails; none of them hangs", async ({ request }, info) => {
  test.skip(info.project.name !== "desktop", "once");
  const html = await (await request.get(HOME)).text();
  const order = [...html.matchAll(/<section id="([a-z]+)"[^>]*data-(rack|table|orbit)/g)].map((m) => `${m[2]} ${m[1]}`);
  expect(order.slice(-2)).toEqual(["orbit footwear", "table accessories"]);
  expect(order.filter((x) => !x.startsWith("rack"))).toHaveLength(2);
  expect(html.match(/data-thing="true"/g)).toHaveLength(15);
  expect(html).not.toMatch(/data-hang="true"[^>]*><[^>]*stand\//);
});

test("arrows, keys and marks turn it, past the end and round again; the shop and the announcement follow", async ({ page }, info) => {
  test.skip(info.project.name === "phone-nojs", "needs JS");
  const errors = listen(page);
  await open(page);
  const t = table(page, "accessories");
  await expect(tag(page, "accessories")).toContainText("01 / 08");
  await expect(t.locator("[data-prev]")).toBeEnabled();
  await t.locator("[data-prev]").click();
  await expect(tag(page, "accessories")).toContainText("08 / 08");
  await expect(t.locator("[aria-live].visually-hidden")).toContainText("8 of 8");
  await t.locator("[data-next]").click();
  await expect(tag(page, "accessories")).toContainText("01 / 08");
  await t.locator("li[data-on] [data-thing]").focus();
  await page.keyboard.press("ArrowRight");
  await expect(tag(page, "accessories")).toContainText("02 / 08");
  await expect(t.locator("li[data-on] [data-thing]")).toBeFocused();
  await t.locator("[data-knot]").nth(5).click();
  await expect(tag(page, "accessories")).toContainText("06 / 08");
  await expect(t.locator("[data-knot]").nth(5)).toHaveAttribute("aria-current", "true");
  await expect(t.locator("li[data-on]")).toHaveCount(1);
  expect(errors).toEqual([]);
});

test("a drag turns it without opening anything, a click behind brings that one round, a click in front opens it", async ({ page }, info) => {
  test.skip(info.project.name === "phone-nojs", "needs JS");
  await open(page);
  const t = table(page, "accessories");
  await page.waitForTimeout(1200); // it has turned to face you
  const disc = await t.locator("[data-disc]").boundingBox();
  const f = await t.locator("li[data-on] [data-thing]").boundingBox();
  if (!disc || !f) throw new Error("no table");
  const x = f.x + f.width / 2;
  const y = f.y + f.height * 0.75;
  await page.mouse.move(x, y);
  await page.mouse.down();
  await page.mouse.move(x - disc.width * 0.25, y + 4, { steps: 12 });
  await page.mouse.up();
  await expect(tag(page, "accessories")).not.toContainText("01 /");
  await expect(page).toHaveURL(`${HOME}#accessories`);
  await expect(t).not.toHaveAttribute("data-dragging", "");
  await page.waitForTimeout(1200);

  await t.locator("[data-knot]").first().click();
  await expect(tag(page, "accessories")).toContainText("01 / 08");
  await page.waitForTimeout(1200);
  await t.locator("[data-thing]").nth(1).dispatchEvent("click"); // standing behind, to the right
  await expect(tag(page, "accessories")).toContainText("02 / 08");
  await expect(page).toHaveURL(`${HOME}#accessories`);
  await page.waitForTimeout(1200);

  const front = t.locator("li[data-on] [data-thing]");
  const href = await front.getAttribute("href");
  const g = await front.boundingBox();
  if (!g) throw new Error("nothing in front");
  await page.mouse.click(g.x + g.width / 2, g.y + g.height * 0.75);
  await expect(page).toHaveURL(new RegExp(`${href}$`));
});

test("the buttons are in reach, and one size asks nothing", async ({ page }, info) => {
  test.skip(info.project.name === "phone-nojs", "needs JS");
  await open(page);
  const bag = tag(page, "accessories");
  await expect(bag).toContainText(/NPR [\d,]+/);
  for (const name of ["Add to Bag", "Order on WhatsApp"]) {
    const b = bag.getByRole("button", { name });
    await expect(b).toBeInViewport({ ratio: 1 });
    expect((await b.boundingBox())?.height).toBeGreaterThanOrEqual(44);
  }
  await bag.getByRole("button", { name: "Add to Bag" }).click();
  await expect(bag.locator("[data-stock-note]")).toHaveText("Added it to the bag");
  await page.goto(`${HOME}bag`);
  await expect(page.locator("main")).toContainText("Tooled leather bag");
  await expect(page.locator("main")).not.toContainText(/size one size/i);
});

test("its tag never covers the thing in front, and stays inside its own table", async ({ page }, info) => {
  test.skip(info.project.name === "phone-nojs", "needs JS");
  await page.emulateMedia({ reducedMotion: "reduce" });
  for (const id of ["accessories"]) {
    await open(page, id);
    const t = table(page, id);
    for (let i = 0; i < 8; i++) {
      await t.locator("[data-knot]").nth(i).click();
      await expect(t.locator("li").nth(i).locator("[data-tag]")).toBeVisible();
      await page.waitForTimeout(60);
      const m = await t.evaluate(async (el) => {
        const li = el.querySelector("li[data-on]");
        const card = li?.querySelector("[data-tag] > div")?.getBoundingClientRect();
        const img = /** @type {HTMLImageElement | null | undefined} */ (li?.querySelector("img[data-cloth-photo]"));
        if (!card || !img) return null;
        await img.decode();
        const c = Object.assign(document.createElement("canvas"), { width: 120, height: 120 });
        const x = /** @type {CanvasRenderingContext2D} */ (c.getContext("2d"));
        x.drawImage(img, 0, 0, 120, 120);
        const a = x.getImageData(0, 0, 120, 120).data;
        const r = img.getBoundingClientRect();
        let [left, right, bottom] = [Infinity, -Infinity, -Infinity];
        for (let k = 0; k < 14400; k++) {
          if (a[k * 4 + 3] < 128) continue;
          left = Math.min(left, r.left + ((k % 120) / 120) * r.width);
          right = Math.max(right, r.left + (((k % 120) + 1) / 120) * r.width);
          bottom = Math.max(bottom, r.top + ((Math.floor(k / 120) + 1) / 120) * r.height);
        }
        const box = el.getBoundingClientRect();
        return {
          gap: Math.max(card.left - right, left - card.right, card.top - bottom),
          inside: card.top >= box.top && card.bottom <= box.bottom && card.left >= 0 && card.right <= innerWidth && left >= -1 && right <= innerWidth + 1,
        };
      });
      expect(m?.gap, `${id} ${i + 1}`).toBeGreaterThan(0);
      expect(m?.inside, `${id} ${i + 1}`).toBe(true);
    }
  }
  const axe = await new AxeBuilder({ page }).analyze();
  expect(axe.violations.map((v) => `${v.id}: ${v.nodes.map((n) => n.target).join(" ")}`)).toEqual([]);
});

test("with a GPU the table is drawn in 3D, and lets go when it is off screen", async ({ page }, info) => {
  test.skip(info.project.name !== "desktop", "one device is enough");
  const errors = listen(page);
  await webgl(page, true);
  await open(page);
  const t = table(page, "accessories");
  await expect(t).toHaveAttribute("data-cloth", "", SET);
  await expect.poll(() => painted(t)).toBeGreaterThan(0.12);
  await t.locator("[data-next]").click();
  await expect(tag(page, "accessories")).toContainText("02 / 08");
  await expect.poll(() => painted(t)).toBeGreaterThan(0.12);
  await page.evaluate(() => scrollTo(0, 0));
  await expect(t.locator("canvas")).toHaveCount(0);
  await expect(t).not.toHaveAttribute("data-cloth", "");
  expect(errors).toEqual([]);
});

test("without WebGL and with reduced motion it still turns", async ({ page }, info) => {
  test.skip(info.project.name === "phone-nojs", "needs JS");
  if (info.project.name === "desktop") await page.emulateMedia({ reducedMotion: "reduce" });
  else await webgl(page, false);
  await open(page, "accessories");
  const t = table(page, "accessories");
  await t.locator("[data-prev]").click();
  await expect(tag(page, "accessories")).toContainText("08 / 08");
  await expect.poll(() => t.locator("li[data-on] [data-thing]").evaluate((el) => Number(el.style.getPropertyValue("--s")))).toBeGreaterThan(0.999);
  await expect(t.locator("canvas")).toHaveCount(0);
  await expect(t.locator("li[data-on] img[data-cloth-photo]")).toBeVisible();
});

test("without JS it is a shelf: every piece in sight of a swipe, each with its own order button", async ({ page }, info) => {
  test.skip(info.project.name !== "phone-nojs", "the no-JS result");
  await page.goto(HOME);
  const forms = page.locator("[data-table] form[action^='https://wa.me/']");
  await expect(forms).toHaveCount(8);
  for (const f of await forms.all()) await expect(f).toBeVisible();
  await expect(page.locator("[data-table] [data-controls]").first()).toBeHidden();
  expect(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth)).toBe(true);
});

test("its own page: it stands, can be seen up close, and the table it came from follows", async ({ page }, info) => {
  await page.goto(`${HOME}piece/tooled-leather-bag`);
  await expect(page.getByRole("heading", { level: 1, name: /Tooled leather bag/ })).toBeVisible();
  await expect(page.locator("[data-sides]")).toHaveCount(0);
  const stage = page.locator("[data-station]").first();
  const photo = stage.locator("[data-garment-img]").first();
  await expect(photo).toBeVisible();
  const size = page.viewportSize();
  if (size?.width === 390 && size.height === 780) {
    // the phone contract, for a thing that is wider than it is tall: it fills the width, and the shop is all in sight
    expect((await photo.boundingBox())?.width).toBeGreaterThanOrEqual(340);
    await expect(stage).toContainText(/COD/);
    await expect(stage.getByRole("button", { name: "Order on WhatsApp" })).toBeInViewport({ ratio: 1 });
  }
  const same = page.getByRole("region", { name: "Also on this table" });
  await expect(same.getByRole("listitem")).toHaveCount(7);
  await expect(same.locator("a[href='/piece/tooled-leather-bag']")).toHaveCount(0);
  await expect(same.locator("a[href='/#accessories']")).toHaveCount(1);
  if (info.project.name === "phone-nojs") return;
  const closer = page.getByRole("button", { name: /^Look closer/ });
  await closer.click();
  await expect(page.getByRole("button", { name: /^Step back/ })).toHaveAttribute("aria-pressed", "true");
  await page.keyboard.press("Escape");
  await expect(closer).toBeVisible();
  const axe = await new AxeBuilder({ page }).analyze();
  expect(axe.violations.map((v) => `${v.id}: ${v.nodes.map((x) => x.target).join(" ")}`)).toEqual([]);
});
