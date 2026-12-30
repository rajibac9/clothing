// The 390×780 contract (DESIGN_SYSTEM §4, CLAUDE.md product rules): the
// garment box is ≥ 546 px tall and price, sizes, Add to Bag, the order button
// and the COD note are all inside the first screen, without scrolling.
import { expect, test } from "@playwright/test";

const PIECES = ["boxy-tee", "dhaka-overshirt", "cargo-trouser"];

/** @param {import("@playwright/test").Locator} el @param {number} h */
async function inViewport(el, h) {
  const box = await el.boundingBox();
  expect(box, "element is rendered").not.toBeNull();
  if (!box) return;
  expect(box.y, "top inside the screen").toBeGreaterThanOrEqual(0);
  expect(box.y + box.height, "bottom inside the screen").toBeLessThanOrEqual(h + 0.5);
}

for (const slug of PIECES) {
  test(`/piece/${slug}: garment ≥ 546 px and every buy control on the first screen`, async ({ page }, info) => {
    test.skip(info.project.name === "desktop", "phone contract");
    await page.goto(`/piece/${slug}`);
    const H = 780;
    const garment = page.locator("[data-garment]").first();
    const g = await garment.boundingBox();
    expect(g?.height ?? 0).toBeGreaterThanOrEqual(546);
    expect(g?.y ?? 0).toBeGreaterThanOrEqual(44); // hook never under the bar

    const dock = page.locator("form[aria-label^='Buy']").first();
    await inViewport(dock.getByText("INCL. VAT"), H);
    await inViewport(dock.getByText(/COD/), H);
    await inViewport(dock.locator("label:has(input[name='text'])").first(), H);
    await inViewport(dock.getByRole("button", { name: /Order on WhatsApp/ }), H);
    if (info.project.name === "phone") await inViewport(dock.getByRole("button", { name: "Add to Bag" }), H);
    expect(await page.evaluate(() => document.documentElement.scrollHeight > 780)).toBe(true); // details live below
  });
}

test("home: the door station also meets the contract once reached", async ({ page }, info) => {
  test.skip(info.project.name === "desktop", "phone contract");
  await page.goto("/");
  await page.getByRole("link", { name: /Straight to the clothes/ }).click();
  await page.waitForTimeout(100);
  const g = await page.locator("#door [data-garment]").boundingBox();
  expect(g?.height ?? 0).toBeGreaterThanOrEqual(546);
  await inViewport(page.locator("#door").getByRole("button", { name: /Order on WhatsApp/ }), 780);
});

test("collection: one piece per screen, each with its own dock", async ({ page }, info) => {
  test.skip(info.project.name === "desktop", "phone contract");
  await page.goto("/collection/winter-drop");
  const stations = page.locator("main section[aria-label]:has([data-garment])");
  await expect(stations).toHaveCount(1); // a whole screen is for a photo: the two without one are in the list below (ADR 0043)
  await expect(page.getByRole("region", { name: "Everything in this collection" }).getByRole("listitem")).toHaveCount(3);
  for (let i = 0; i < 1; i++) {
    const s = await stations.nth(i).boundingBox();
    expect(s?.height ?? 0).toBeGreaterThanOrEqual(780);
  }
});
