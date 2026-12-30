// The bar, the bag and the visit page in the Rack's own language (ADR 0027;
// :3132, the build as shipped).
import AxeBuilder from "@axe-core/playwright";
import { expect, test } from "@playwright/test";

const HOME = "http://localhost:3132/";
const BOMBER = { piece: "satin-bomber", size: "M" };
/** @param {import("@playwright/test").Page} page */
const menu = (page) => page.getByRole("navigation", { name: "Shop by kind" });
/** @param {import("@playwright/test").Page} page */
const shop = (page) => page.getByRole("button", { name: "Shop", exact: true });

/** @param {import("@playwright/test").Page} page */
async function bagOne(page) {
  await page.goto(`${HOME}piece/${BOMBER.piece}`);
  await page.locator(`main form label:has(input[data-size='${BOMBER.size}'])`).first().click();
  await page.getByRole("button", { name: "Add to Bag" }).click();
  await expect(page.getByRole("link", { name: "Bag 1 piece" })).toBeVisible();
}

test("Shop opens every kind from any page, with and without JavaScript", async ({ page }, info) => {
  await page.goto(`${HOME}visit`);
  await expect(menu(page)).toBeHidden();
  await shop(page).click();
  await expect(menu(page).getByRole("link")).toHaveCount(10); // nine kinds, and everything
  await expect(menu(page).getByRole("link", { name: "Shirts, 7 pieces" })).toBeInViewport({ ratio: 1 });
  await page.keyboard.press("Escape");
  await expect(menu(page)).toBeHidden();
  await shop(page).click();
  await menu(page).getByRole("link", { name: "Shirts, 7 pieces" }).click();
  await expect(page).toHaveURL(`${HOME}shop/shirts`);
  await expect(page.getByRole("heading", { level: 1, name: "Shirts" })).toBeVisible();
  if (info.project.name !== "phone-nojs") await expect(menu(page)).toBeHidden();
});

test("the bar says where you are, stays in reach on inner pages, and leaves the home to its kinds", async ({ page }, info) => {
  test.skip(info.project.name === "phone-nojs", "needs JS");
  await page.goto(`${HOME}piece/satin-bomber`);
  const bar = page.getByRole("banner").first();
  await page.evaluate(() => scrollTo(0, 700));
  await expect(bar).toBeInViewport({ ratio: 1 });
  await expect(bar.locator("[aria-current]")).toHaveCount(0);
  await bar.getByRole("link", { name: /^Bag/ }).click();
  await expect(page).toHaveURL(`${HOME}bag`);
  await expect(bar.getByRole("link", { name: /^Bag/ })).toHaveAttribute("aria-current", "page");
  await bar.getByRole("link", { name: "Closet Nepal" }).click();
  await expect(page).toHaveURL(HOME);
  await page.evaluate(() => scrollTo(0, 700));
  await expect(bar).not.toBeInViewport();
  await expect(page.getByRole("navigation", { name: "Kinds of clothes" })).toBeInViewport({ ratio: 1 });
});

test("an empty bag leads back to the clothes", async ({ page }, info) => {
  test.skip(info.project.name === "phone-nojs", "needs JS");
  await page.goto(`${HOME}bag`);
  await expect(page.getByText("Nothing in the bag yet.")).toBeVisible();
  await expect(page.locator("main").getByRole("link")).toHaveCount(9);
});

test("the bag: the garment hangs, checkout asks for the area, and the message is ready for the shop's order form", async ({ page }, info) => {
  test.skip(info.project.name === "phone-nojs", "needs JS");
  await bagOne(page);
  await page.goto(`${HOME}bag`);
  await expect(page.locator("strong")).toHaveText("NPR 6,500");
  await expect.poll(() => page.locator("main [data-hung] img").evaluate((i) => /** @type {HTMLImageElement} */ (i).naturalWidth)).toBeGreaterThan(100);
  const send = page.getByRole("link", { name: "Or send the bag on WhatsApp" });
  await expect(send).toBeInViewport({ ratio: 1 });
  const text = async () => new URL((await send.getAttribute("href")) ?? "").searchParams.get("text") ?? "";
  expect(await text()).toMatch(/Deliver to:\nName:/);
  await expect(page.getByText("Delivery is added at checkout, by area.")).toBeVisible();
  await expect(page.getByRole("radio")).toHaveCount(0); // asked once, at checkout (ADR 0036)
  const first = await text();
  expect(first).toContain("Code DEMO-SATIN-BOMBER-M");
  const ref = /Order reference: (W-[2-9A-Z]{5})/.exec(first)?.[1];
  expect(ref).toBeTruthy();
  await page.reload();
  await expect(page.locator("strong")).toHaveText("NPR 6,500");
  expect(await text()).toContain(`Order reference: ${ref}`); // the same bag is the same order
  await page.getByRole("button", { name: "One more" }).click();
  await expect(page.locator("strong")).toHaveText("NPR 13,000");
  expect(await text()).not.toContain(String(ref));
});

test("the visit page marks today and has the way there on the first screen", async ({ page }, info) => {
  await page.clock.setFixedTime(new Date("2026-12-28T05:00:00Z")); // a Monday, 10:45 in Kathmandu
  await page.goto(`${HOME}visit`);
  await expect(page.locator("main").getByRole("link", { name: "Get directions" })).toBeInViewport({ ratio: 1 });
  await expect(page.locator("main").getByRole("link", { name: "Get directions" })).toHaveAttribute("href", /^https:\/\/www\.google\.com\/maps\/dir\//);
  await expect(page.locator('a[href*="openstreetmap"]')).toHaveCount(0);
  await expect(page.locator("[data-bar] a", { hasText: "Ask on WhatsApp" }).locator("svg")).toHaveCount(1);
  await expect(page.getByRole("row", { name: /Mon 10:00–19:30/i })).toBeVisible();
  if (info.project.name === "phone-nojs") return;
  const weight = (/** @type {RegExp} */ day) => page.getByRole("row", { name: day }).locator("td").last().evaluate((c) => getComputedStyle(c).fontWeight);
  expect(await weight(/mon/i)).toBe("600");
  expect(await weight(/tue/i)).toBe("400");
});

test("the open menu, the bag and the visit page pass axe, and nothing runs off the side", async ({ page }, info) => {
  test.skip(info.project.name === "phone-nojs", "needs JS");
  await bagOne(page);
  for (const path of ["bag", "visit"]) {
    await page.goto(HOME + path);
    if (path === "bag") await expect(page.locator("strong")).toHaveText("NPR 6,500");
    else {
      await shop(page).click();
      await expect(menu(page)).toBeVisible();
      await page.waitForTimeout(400);
    }
    expect((await new AxeBuilder({ page }).analyze()).violations.map((v) => `${v.id}: ${v.nodes[0]?.html}`)).toEqual([]);
    expect(await page.evaluate(() => document.documentElement.scrollWidth - innerWidth)).toBeLessThanOrEqual(0);
  }
});
