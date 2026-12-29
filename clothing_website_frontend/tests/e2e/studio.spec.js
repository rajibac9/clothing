// The Studio redesign (ADR 0021) on closet-nepal (:3132, the build as shipped): a normally
// scrolling page, complete without JS; with JS + WebGL a canvas behind the
// page (never over a photo), axe clean, and the spotlight sells in plain DOM.
import AxeBuilder from "@axe-core/playwright";
import { expect, test } from "@playwright/test";

// :3130 serves the Shutter-pinned build (.next-shutter); :3132 serves .next as shipped
const STUDIO = "http://localhost:3132/studio";

test("shoppable without JS: hero, collections, rail, spotlight dock", async ({ page }, info) => {
  test.skip(info.project.name !== "phone-nojs", "the no-JS result");
  await page.goto(STUDIO);
  await expect(page.getByRole("heading", { level: 1 })).toContainText("Closet");
  await expect(page.locator("[data-studio] img[data-garment-img]").first()).toBeVisible();
  expect(await page.locator("[data-studio] ul[aria-label^='Pieces on the rail'] li").count()).toBeGreaterThan(3);
  await expect(page.locator("[data-studio] form[action^='https://wa.me/']")).toHaveCount(1);
  await expect(page.locator("[data-studio]")).not.toHaveAttribute("data-live", "");
});

test("the 3D sits behind the page and the page stays accessible", async ({ page }, info) => {
  test.skip(info.project.name === "phone-nojs", "needs JS");
  await page.goto(STUDIO);
  const webgl = await page.evaluate(() => Boolean(document.createElement("canvas").getContext("webgl2")));
  if (webgl) {
    await expect(page.locator("[data-studio]")).toHaveAttribute("data-live", "", { timeout: 20_000 });
    const z = await page.locator("[data-studio-canvas]").evaluate((el) => getComputedStyle(el).zIndex);
    expect(Number(z)).toBeLessThan(0); // behind every photo and control (law 4, 5)
    const pe = await page.locator("[data-studio-canvas]").evaluate((el) => getComputedStyle(el).pointerEvents);
    expect(pe).toBe("none");
  }
  const spot = page.locator("[data-studio] form[action^='https://wa.me/']");
  await spot.scrollIntoViewIfNeeded();
  await expect(spot.getByRole("button", { name: "Add to Bag" })).toBeVisible();
  // let reveals finish, then check
  await page.evaluate(() => document.querySelectorAll("[data-reveal]").forEach((el) => el.setAttribute("data-in", "")));
  await page.waitForTimeout(1400);
  const axe = await new AxeBuilder({ page }).include("[data-studio]").analyze();
  expect(axe.violations.map((v) => `${v.id}: ${v.nodes.length}`)).toEqual([]);
});
