// The shoe wheel (ADR 0031; :3132, the build as shipped): the reference video's
// screen, turned by its ridged wheel, the shoes, or keys, with the shop beside it.
import AxeBuilder from "@axe-core/playwright";
import { expect, test } from "@playwright/test";

const HOME = "http://localhost:3132/";
const N = 7;

/** @typedef {import("@playwright/test").Page} Page */

/** @param {Page} page */
const stage = (page) => page.locator("#footwear[data-orbit]");
/** @param {Page} page */
const tag = (page) => stage(page).locator("li[data-on] [data-tag]");

/** @param {Page} page */
async function open(page) {
  await page.goto(`${HOME}#footwear`);
  await expect(stage(page)).toHaveAttribute("data-live", "");
  await stage(page).evaluate((el) => el.scrollIntoView({ block: "end" }));
}

/** The shoe in focus has rolled into place. @param {Page} page */
const settled = (page) => expect.poll(() => stage(page).locator("li[data-on] [data-thing]").evaluate((el) => Number(el.style.getPropertyValue("--s")))).toBeGreaterThan(0.999);

test("every shoe is on the wheel, first one in focus, in the page itself", async ({ request }, info) => {
  test.skip(info.project.name !== "desktop", "once");
  const html = await (await request.get(HOME)).text();
  const section = html.slice(html.indexOf('<section id="footwear"'), html.indexOf('<section id="accessories"'));
  expect(section.match(/data-thing="true"/g)).toHaveLength(N);
  expect(section).toContain("Royal high-top");
  expect(section).not.toMatch(/data-disc|data-hang/);
});

test("the wheel: a click on a half, keys, and round past the end; the shop and the announcement follow", async ({ page }, info) => {
  test.skip(info.project.name === "phone-nojs", "needs JS");
  /** @type {string[]} */
  const errors = [];
  page.on("pageerror", (e) => errors.push(e.message));
  page.on("console", (m) => m.type() === "error" && errors.push(m.text()));
  await open(page);
  const wheel = stage(page).getByRole("slider", { name: "Turn the wheel: Shoes" });
  await expect(tag(page)).toContainText("01 / 07");
  const box = await wheel.boundingBox();
  if (!box) throw new Error("no wheel");
  expect(box.height).toBeGreaterThanOrEqual(44);
  await wheel.click({ position: { x: box.width * 0.8, y: box.height / 2 } });
  await expect(tag(page)).toContainText("02 / 07");
  await expect(wheel).toHaveAttribute("aria-valuenow", "2");
  await wheel.click({ position: { x: box.width * 0.2, y: box.height / 2 } });
  await expect(tag(page)).toContainText("01 / 07");
  await wheel.press("ArrowLeft");
  await expect(tag(page)).toContainText("07 / 07");
  await expect(stage(page).locator("[aria-live].visually-hidden")).toContainText("7 of 7");
  await wheel.press("ArrowRight");
  await wheel.press("End");
  await expect(wheel).toHaveAttribute("aria-valuetext", /, 7 of 7$/);
  await wheel.press("Home");
  await expect(tag(page)).toContainText("Royal high-top");
  await expect(stage(page).locator("li[data-on]")).toHaveCount(1);
  expect(errors).toEqual([]);
});

test("dragging the wheel right rolls the next shoe up from the left; dragging a shoe opens nothing", async ({ page }, info) => {
  test.skip(info.project.name === "phone-nojs", "needs JS");
  await open(page);
  await settled(page);
  const next = stage(page).locator("[data-thing]").nth(1);
  const from = (await next.boundingBox())?.x ?? 0;
  const w = await stage(page).locator("[data-wheel]").boundingBox();
  if (!w) throw new Error("no wheel");
  const y = w.y + w.height / 2;
  await page.mouse.move(w.x + w.width * 0.4, y);
  await page.mouse.down();
  await page.mouse.move(w.x + w.width * 0.4 + w.width / 6 + 3, y, { steps: 10 });
  await page.waitForTimeout(150); // held still: no flick
  await page.mouse.up();
  await expect(tag(page)).toContainText("02 / 07");
  await settled(page);
  expect((await next.boundingBox())?.x ?? 0).toBeGreaterThan(from);

  const shoe = await stage(page).locator("li[data-on] [data-thing]").boundingBox();
  if (!shoe) throw new Error("no shoe");
  const [sx, sy] = [shoe.x + shoe.width / 2, shoe.y + shoe.height * 0.6];
  await page.mouse.move(sx, sy);
  await page.mouse.down();
  await page.mouse.move(sx + shoe.width * 0.7, sy + 3, { steps: 10 });
  await page.waitForTimeout(150);
  await page.mouse.up();
  await expect(tag(page)).toContainText("03 / 07");
  await expect(page).toHaveURL(`${HOME}#footwear`);
});

test("a shoe beside it comes round; the one in focus opens its own page", async ({ page }, info) => {
  test.skip(info.project.name === "phone-nojs", "needs JS");
  await open(page);
  await settled(page);
  await stage(page).locator("[data-thing]").nth(1).dispatchEvent("click");
  await expect(tag(page)).toContainText("Trail runner");
  await expect(page).toHaveURL(`${HOME}#footwear`);
  await settled(page);
  await stage(page).locator("li[data-on] [data-thing]").click();
  await expect(page).toHaveURL(`${HOME}piece/trail-runner`);
});

test("turning the page's own scroll wheel over it scrolls the page, never the shoes", async ({ page }, info) => {
  test.skip(info.project.name !== "desktop", "a mouse");
  await open(page);
  await settled(page);
  const before = await page.evaluate(() => scrollY);
  await page.mouse.move(700, 400);
  await page.mouse.wheel(0, -400);
  await expect.poll(() => page.evaluate(() => scrollY)).toBeLessThan(before - 200);
  await expect(tag(page)).toContainText("01 / 07");
});

test("name, price, sizes and both buttons are in sight, off the shoe, and it goes in the bag", async ({ page }, info) => {
  test.skip(info.project.name === "phone-nojs", "needs JS");
  await page.emulateMedia({ reducedMotion: "reduce" });
  await open(page);
  const wheel = stage(page).locator("[data-wheel]");
  for (let i = 0; i < N; i++) {
    if (i) await wheel.press("ArrowRight");
    await expect(tag(page)).toContainText(`0${i + 1} / 07`);
    await settled(page);
    const clash = await stage(page).evaluate((el) => {
      const li = el.querySelector("li[data-on]");
      const shoe = li?.querySelector("[data-thing]")?.getBoundingClientRect();
      const box = el.getBoundingClientRect();
      const parts = [...(li?.querySelectorAll("[data-tag] :is(h3, p, [data-part])") ?? []), ...el.querySelectorAll("[data-wheel]")];
      if (!shoe) return ["no shoe"];
      return parts.flatMap((p) => {
        const r = p.getBoundingClientRect();
        if (!r.width || !r.height) return [];
        const over = r.left < shoe.right && r.right > shoe.left && r.top < shoe.bottom && r.bottom > shoe.top;
        const out = r.left < 0 || r.right > innerWidth + 1 || r.top < box.top - 1 || r.bottom > box.bottom + 1;
        return over || out ? [`${p.tagName} ${p.getAttribute("data-part") ?? ""} ${over ? "over the shoe" : "outside"}`] : [];
      });
    });
    expect(clash, `shoe ${i + 1}`).toEqual([]);
  }
  await wheel.press("Home");
  const shop = tag(page);
  await expect(shop).toContainText(/NPR [\d,]+/);
  await expect(shop).toContainText(/COD/);
  for (const name of ["Add to Bag", "Order on WhatsApp"]) {
    const b = shop.getByRole("button", { name });
    await expect(b).toBeInViewport({ ratio: 1 });
    expect((await b.boundingBox())?.height).toBeGreaterThanOrEqual(44);
  }
  await shop.getByRole("button", { name: "Add to Bag" }).click();
  await expect(shop.locator("[data-stock-note]")).toHaveText("Choose a size");
  await shop.locator("input[data-variant]").nth(1).check({ force: true });
  await shop.getByRole("button", { name: "Add to Bag" }).click();
  await expect(shop.locator("[data-stock-note]")).toHaveText(/^Added \d+ to the bag$/);
  const axe = await new AxeBuilder({ page }).analyze();
  expect(axe.violations.map((v) => `${v.id}: ${v.nodes.map((n) => n.target).join(" ")}`)).toEqual([]);
  await page.goto(`${HOME}bag`);
  await expect(page.locator("main")).toContainText("Royal high-top");
});

test("without JS it is a shelf, every pair with its own order button", async ({ page }, info) => {
  test.skip(info.project.name !== "phone-nojs", "the no-JS result");
  await page.goto(HOME);
  const forms = stage(page).locator("form[action^='https://wa.me/']");
  await expect(forms).toHaveCount(N);
  for (const f of await forms.all()) await expect(f).toBeVisible();
  await expect(stage(page).locator("[data-controls]")).toBeHidden();
  await expect(stage(page).getByRole("heading", { name: "Shoes" })).toBeVisible();
  expect(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth)).toBe(true);
});

test("a shoe's own page: it floats over the same circles, can be seen up close, and more shoes follow", async ({ page }, info) => {
  const got = await page.goto(`${HOME}piece/royal-high-top`);
  expect(await got?.text()).toContain("Royal high-top"); // all of it is there before any script
  await expect(page.getByRole("heading", { level: 1, name: /Royal high-top/ })).toBeVisible();
  const first = page.locator("[data-station]").first();
  await expect(first.locator("[data-floating]")).toHaveCount(1);
  await expect(first.locator("[data-disc]")).toHaveCount(0);
  const photo = first.locator("[data-garment-img]").first();
  await expect(photo).toBeVisible();
  const size = page.viewportSize();
  if (size?.width === 390 && size.height === 780) {
    expect((await photo.boundingBox())?.width).toBeGreaterThanOrEqual(340);
    await expect(first).toContainText(/COD/);
    await expect(first.getByRole("button", { name: "Order on WhatsApp" })).toBeInViewport({ ratio: 1 });
  }
  const more = page.getByRole("region", { name: "More shoes" });
  await expect(more.getByRole("listitem")).toHaveCount(N - 1);
  await expect(more.locator("a[href='/#footwear']")).toHaveCount(1);
  if (info.project.name === "phone-nojs") return;
  const closer = page.getByRole("button", { name: /^Look closer/ });
  await closer.click();
  await expect(page.getByRole("button", { name: /^Step back/ })).toHaveAttribute("aria-pressed", "true");
  await expect(first.locator("canvas")).toHaveCount(0);
  await page.keyboard.press("Escape");
  await expect(closer).toBeVisible();
  const axe = await new AxeBuilder({ page }).analyze();
  expect(axe.violations.map((v) => `${v.id}: ${v.nodes.map((x) => x.target).join(" ")}`)).toEqual([]);
});

test("Add to Bag makes the shoe hop, and it lands again", async ({ page }, info) => {
  test.skip(info.project.name === "phone-nojs", "needs JS");
  await open(page);
  await settled(page);
  await tag(page).locator("input[data-variant]").nth(1).check({ force: true });
  const top = page.evaluate(
    () =>
      new Promise((done) => {
        const cut = /** @type {Element} */ (document.querySelector("#footwear li[data-on] [data-shoe-photo]"));
        let high = 0;
        const from = performance.now();
        const look = () => {
          high = Math.min(high, parseFloat(getComputedStyle(cut).translate.split(" ")[1] ?? "0"));
          if (performance.now() - from < 3000) requestAnimationFrame(look);
          else done({ high, now: parseFloat(getComputedStyle(cut).translate.split(" ")[1] ?? "0") });
        };
        look();
      }),
  );
  await tag(page).getByRole("button", { name: "Add to Bag" }).click();
  const seen = /** @type {{ high: number, now: number }} */ (await top);
  expect(seen.high).toBeLessThan(-1); // % of its own height
  expect(seen.now).toBeCloseTo(0, 0);
});
