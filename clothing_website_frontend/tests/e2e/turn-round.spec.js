// A garment photographed from behind turns all the way round, on the home rail
// and on its own page (ADR 0028, 0029; :3132). The leather biker jacket is red
// on both sides, so on its way to the browser its back is swapped for a navy
// shirt: the colour on screen then says which side is showing.
import { expect, test } from "@playwright/test";

const HOME = "http://localhost:3132/";
const PIECE = `${HOME}piece/leather-biker-jacket`;
const BACK = "/assets/samples/hang/leather-biker-jacket-back.webp";
const FRONT = "/assets/samples/hang/leather-biker-jacket.webp";

/** Drawn in software with six browsers at once, the cloth takes a while to hang. */
const HUNG = { timeout: 20_000 };

/** @typedef {import("@playwright/test").Page} Page */

/** @param {Page} page */
const navyBack = (page) => page.route(`**${BACK}`, (r) => r.fulfill({ path: "public/assets/samples/hang/navy-linen-shirt.webp", contentType: "image/webp" }));

/** @param {Page} page @param {boolean} on */
const webgl = (page, on) =>
  page.addInitScript((yes) => {
    const real = HTMLCanvasElement.prototype.getContext;
    // @ts-expect-error -- a test shim over an overloaded method
    HTMLCanvasElement.prototype.getContext = function (kind, o) {
      return kind === "webgl2" && !yes ? null : real.call(this, kind, o && { ...o, failIfMajorPerformanceCaveat: false });
    };
  }, on);

/** The rail is the home's second screen, below the closet (ADR 0041). @param {Page} page */
const toRail = (page) => page.evaluate(() => document.querySelector("#jackets")?.scrollIntoView({ block: "start", behavior: "instant" }));

const sides = (/** @type {Page} */ page) => page.getByRole("group", { name: "Side of Leather biker jacket" });
const button = (/** @type {Page} */ page, /** @type {"Front" | "Back"} */ name) => sides(page).getByRole("button", { name });
const pressed = (/** @type {Page} */ page, /** @type {"Front" | "Back"} */ name) => expect(button(page, name)).toHaveAttribute("aria-pressed", "true");

/** Which side is seen, in the middle of the garment; a slow test machine may have let the cloth go. @param {Page} page @param {string} [stage] */
const side = (page, stage = "[data-station]") =>
  page.locator(stage).first().evaluate((el, back) => {
    const c = /** @type {HTMLCanvasElement | null} */ (el.querySelector("canvas[data-stage]"));
    if (!c) return el.querySelector("li[data-on] img[data-cloth-photo], [data-garment-img]")?.getAttribute("src") === back ? "back" : "front";
    const x = /** @type {CanvasRenderingContext2D} */ (Object.assign(document.createElement("canvas"), { width: 90, height: 60 }).getContext("2d"));
    x.drawImage(c, 0, 0, 90, 60);
    const root = /** @type {HTMLElement} */ (c.parentElement).getBoundingClientRect();
    const g = /** @type {HTMLElement} */ (c.parentElement?.querySelector("li[data-on] [data-hang], [data-garment]")).getBoundingClientRect();
    const px = (/** @type {number} */ v) => Math.round(((v - root.left) / root.width) * 90);
    const py = (/** @type {number} */ v) => Math.round(((v - root.top) / root.height) * 60);
    const [l, t] = [px(g.left + g.width * 0.36), py(g.top + g.height * 0.4)];
    const d = x.getImageData(l, t, Math.max(1, px(g.left + g.width * 0.62) - l), Math.max(1, py(g.top + g.height * 0.7) - t)).data;
    let red = 0;
    let navy = 0;
    for (let i = 0; i < d.length; i += 4) {
      if (d[i + 3] < 220) continue;
      if (d[i] > d[i + 2] + 40) red++;
      else if (d[i + 2] > d[i] + 15) navy++;
    }
    return red > navy * 4 ? "front" : navy > red * 4 ? "back" : "between";
  }, BACK);

/** @param {Page} page */
function listen(page) {
  /** @type {string[]} */
  const errors = [];
  page.on("pageerror", (e) => errors.push(e.message));
  page.on("console", (m) => m.type() === "error" && errors.push(m.text()));
  return errors;
}

test("its own page: the switch and a drag turn it right round, and it rests on a side", async ({ page }, info) => {
  test.skip(info.project.name === "phone-nojs", "needs JS");
  const errors = listen(page);
  await webgl(page, true);
  await navyBack(page);
  await page.goto(PIECE);
  await expect(page.locator("[data-station]").first()).toHaveAttribute("data-cloth", "", HUNG);
  await expect.poll(() => side(page)).toBe("front");
  await pressed(page, "Front");
  for (const name of /** @type {const} */ (["Front", "Back"])) expect((await button(page, name).boundingBox())?.height).toBeGreaterThanOrEqual(44);

  await button(page, "Back").click();
  await pressed(page, "Back");
  await expect.poll(() => side(page)).toBe("back");
  await button(page, "Back").click(); // already there: it stays
  await pressed(page, "Back");
  await button(page, "Front").click();
  await expect.poll(() => side(page)).toBe("front");

  const box = await page.locator("[data-garment]").first().boundingBox();
  if (!box) throw new Error("no garment");
  /** @param {number} px */
  const drag = async (px) => {
    const y = box.y + box.height * 0.45;
    const x = box.x + box.width / 2 - px / 2;
    await page.mouse.move(x, y);
    await page.mouse.down();
    for (let i = 1; i <= 12; i++) {
      await page.mouse.move(x + (px * i) / 12, y);
      await page.waitForTimeout(25);
    }
    await page.waitForTimeout(500); // held still: no flick
    await page.mouse.up();
  };
  const wide = Math.min(520, page.viewportSize()?.width ?? 0);
  await drag(wide * 0.55); // half a turn
  await pressed(page, "Back");
  await expect.poll(() => side(page)).toBe("back");
  await drag(wide * 0.12); // not enough: it goes back to the side it was on
  await pressed(page, "Back");
  await expect.poll(() => side(page)).toBe("back");

  // buying is untouched, and out of sight it is hung the right way again
  await page.locator("input[data-size='M']").check({ force: true });
  await page.getByRole("button", { name: "Add to Bag" }).click();
  await expect(page.getByRole("link", { name: "Bag 1 piece" })).toBeVisible();
  await page.evaluate(() => scrollTo(0, document.body.scrollHeight));
  await expect(page.locator("[data-station] [data-side-button='front']").first()).toHaveAttribute("aria-pressed", "true");
  expect(errors).toEqual([]);
});

test("the home rail: Front | Back turns the garment in front; it faces you again when it leaves", async ({ page }, info) => {
  test.skip(info.project.name === "phone-nojs", "needs JS");
  const errors = listen(page);
  await webgl(page, true);
  await navyBack(page);
  await page.goto(HOME);
  await toRail(page);
  await expect(page.locator("#jackets")).toHaveAttribute("data-cloth", "", HUNG);
  await expect.poll(() => side(page, "#jackets")).toBe("front");
  await expect(sides(page)).toBeInViewport({ ratio: 1 });
  // on the line over the name, clear of the kinds that stay on top (ADR 0043)
  const [s, t] = await Promise.all([sides(page).boundingBox(), page.locator("#jackets li[data-on] [data-tag]").boundingBox()]);
  expect(s?.x).toBeGreaterThanOrEqual(t?.x ?? Infinity);
  expect((s?.x ?? Infinity) + (s?.width ?? 0)).toBeLessThanOrEqual((t?.x ?? 0) + (t?.width ?? 0) + 1);
  for (const name of /** @type {const} */ (["Front", "Back"])) expect((await button(page, name).boundingBox())?.height).toBeGreaterThanOrEqual(44);
  await button(page, "Back").click();
  await pressed(page, "Back");
  await expect.poll(() => side(page, "#jackets")).toBe("back");
  await expect(page).toHaveURL(HOME); // turning is not opening
  await button(page, "Front").click();
  await expect.poll(() => side(page, "#jackets")).toBe("front");

  await button(page, "Back").click();
  await expect.poll(() => side(page, "#jackets")).toBe("back");
  await page.locator("#jackets [data-next]").click();
  await expect(page.locator("#jackets li[data-on]")).toHaveAttribute("data-slug", "satin-bomber");
  await expect(sides(page)).toHaveCount(0); // no photo of the bomber's back, no switch
  await page.locator("#jackets [data-prev]").click();
  await pressed(page, "Front");
  await expect.poll(() => side(page, "#jackets")).toBe("front");
  expect(errors).toEqual([]);
});

test("without WebGL, or with reduced motion, the back is there too, on both pages", async ({ page }, info) => {
  test.skip(info.project.name === "phone-nojs", "needs JS");
  if (info.project.name === "desktop") await page.emulateMedia({ reducedMotion: "reduce" });
  else await webgl(page, false);
  for (const [url, photo] of [[PIECE, "[data-garment-img]"], [HOME, "#jackets li[data-on] img[data-cloth-photo]"]]) {
    await page.goto(url);
    const img = page.locator(photo).first();
    await button(page, "Back").focus();
    await page.keyboard.press("Enter");
    await expect(img).toHaveAttribute("src", BACK);
    await pressed(page, "Back");
    await button(page, "Front").focus();
    await page.keyboard.press("Enter");
    await expect(img).toHaveAttribute("src", FRONT);
  }
});

test("if the graphics card gives up while its back is showing, its back still shows", async ({ page }, info) => {
  test.skip(info.project.name !== "desktop", "one device is enough");
  await page.addInitScript(() => {
    const real = HTMLCanvasElement.prototype.getContext;
    // @ts-expect-error -- a test shim over an overloaded method
    HTMLCanvasElement.prototype.getContext = function (kind, o) {
      const made = real.call(this, kind, o && { ...o, failIfMajorPerformanceCaveat: false });
      if (kind === "webgl2") {
        // the clothes are drawn on a card off the page; the closet's canvas is on it, and is not the one to lose
        const before = /** @type {any} */ (window).lose;
        Object.assign(window, { lose: () => (before?.(), this.isConnected || /** @type {any} */ (made)?.getExtension("WEBGL_lose_context").loseContext()) });
      }
      return made;
    };
  });
  for (const [url, root, photo] of [[PIECE, "[data-station]", "[data-garment-img]"], [HOME, "#jackets", "#jackets li[data-on] img[data-cloth-photo]"]]) {
    await page.goto(url);
    await toRail(page);
    await expect(page.locator(root).first()).toHaveAttribute("data-cloth", "", HUNG);
    await button(page, "Back").click();
    await page.waitForTimeout(300); // half way round
    await page.evaluate(() => /** @type {any} */ (window).lose());
    await expect(page.locator(root).first()).not.toHaveAttribute("data-cloth", "");
    await expect(page.locator(photo).first()).toHaveAttribute("src", BACK);
    await pressed(page, "Back");
    await button(page, "Front").click();
    await expect(page.locator(photo).first()).toHaveAttribute("src", FRONT);
  }
});

test("a back that never arrives is not offered, and nothing breaks", async ({ page }, info) => {
  test.skip(info.project.name !== "desktop", "one device is enough");
  await webgl(page, true);
  await page.route(`**${BACK}`, (r) => r.abort());
  await page.goto(PIECE);
  await expect(page.locator("[data-station]").first()).toHaveAttribute("data-cloth", "", HUNG);
  await expect(page.getByRole("button", { name: /^Look closer/ })).toBeVisible();
  await expect(sides(page)).toHaveCount(0);
  await expect.poll(() => side(page)).toBe("front");
  await page.goto(HOME);
  await toRail(page);
  await expect(page.locator("#jackets")).toHaveAttribute("data-cloth", "", HUNG);
  await expect(sides(page)).toHaveCount(0);
  await expect.poll(() => side(page, "#jackets")).toBe("front");
});

test("the back is on the hanger, not repeated below; without JavaScript it is a picture instead", async ({ page }, info) => {
  await page.goto(PIECE);
  const figure = page.getByRole("figure").filter({ hasText: /^Back$/ });
  if (info.project.name === "phone-nojs") {
    await expect(figure).toHaveCount(1);
    await figure.scrollIntoViewIfNeeded();
    await expect(figure.locator("img")).toHaveAttribute("src", BACK);
  } else {
    await expect(sides(page)).toBeInViewport({ ratio: 1 });
    await expect(page.getByRole("button", { name: /^Look closer/ })).toBeInViewport({ ratio: 1 });
    await expect(figure).toHaveCount(0);
    await expect(page.locator(`main img[src='${BACK}']`)).toHaveCount(0);
  }
  await page.goto(`${HOME}piece/satin-bomber`);
  await expect(page.locator("[data-sides]")).toHaveCount(0);
  await expect(figure).toHaveCount(0);
});
