// Order intent: WhatsApp per piece (with and without JS), Add to Bag, the bag,
// live stock, and colour switching.
import { expect, test } from "@playwright/test";

/** Capture the wa.me navigation instead of leaving the site. @param {import("@playwright/test").Page} page */
async function catchWhatsApp(page) {
  /** @type {string[]} */
  const urls = [];
  await page.route("https://wa.me/**", (route) => {
    urls.push(route.request().url());
    return route.fulfill({ status: 200, contentType: "text/html", body: "<p>wa</p>" });
  });
  return urls;
}

test("WhatsApp order carries piece, colour, size and price (works with JS off)", async ({ page }, info) => {
  test.skip(info.project.name === "desktop", "phone flows");
  const urls = await catchWhatsApp(page);
  await page.goto("/piece/boxy-tee");
  if (info.project.name === "phone-nojs") await expect(page.getByRole("button", { name: "Add to Bag" })).toBeHidden();
  await page.locator("label:has(input[data-size='S'])").click();
  await page.getByRole("button", { name: /Order on WhatsApp/ }).click();
  await expect.poll(() => urls.length).toBe(1);
  const url = new URL(urls[0]);
  expect(url.pathname).toBe("/9779800000001");
  const text = url.searchParams.get("text") ?? "";
  expect(text).toContain("Boxy tee · Black · size S · NPR 2,450");
  expect(text).toContain("https://closet-nepal.test/piece/boxy-tee");
});

test("a sold-out size cannot be chosen", async ({ page }, info) => {
  test.skip(info.project.name === "desktop", "phone flows");
  await page.goto("/piece/boxy-tee");
  await expect(page.locator("input[data-size='M']")).toBeDisabled();
});

test("ordering without a size asks for one (JS)", async ({ page }, info) => {
  test.skip(info.project.name !== "phone", "needs the island");
  const urls = await catchWhatsApp(page);
  await page.goto("/piece/boxy-tee");
  await expect(page.getByRole("button", { name: "Add to Bag" })).toBeVisible(); // hydrated
  await page.getByRole("button", { name: /Order on WhatsApp/ }).click();
  await expect(page.locator("[data-stock-note]").first()).toHaveText("Choose a size");
  expect(urls).toHaveLength(0);
});

test("live stock arriving late keeps the 'Choose a size' prompt", async ({ page }, info) => {
  test.skip(info.project.name !== "phone", "needs the island");
  /** @type {() => void} */
  let release = () => {};
  const held = new Promise((r) => (release = () => r(undefined)));
  await page.route("**/api/storefront/stock?piece=boxy-tee", async (route) => {
    await held;
    await route.continue();
  });
  await page.goto("/piece/boxy-tee");
  await expect(page.getByRole("button", { name: "Add to Bag" })).toBeVisible();
  await page.getByRole("button", { name: /Order on WhatsApp/ }).click();
  const note = page.locator("[data-stock-note]").first();
  await expect(note).toHaveText("Choose a size");
  const stock = page.waitForResponse("**/api/storefront/stock?piece=boxy-tee");
  release();
  await stock;
  await page.waitForTimeout(100);
  await expect(note).toHaveText("Choose a size");
});

test("live stock overrides the cached page", async ({ page }, info) => {
  test.skip(info.project.name !== "phone", "needs the island");
  await page.route("**/api/storefront/stock?piece=boxy-tee", (route) =>
    route.fulfill({
      json: {
        asOf: new Date().toISOString(),
        pieces: {
          "boxy-tee": {
            variants: {
              "kd-v-001-s": { available: 0, status: "out_of_stock", price: "2450.00" },
              "kd-v-001-m": { available: 2, status: "low_stock", price: "2450.00" },
              "kd-v-001-l": { available: 10, status: "in_stock", price: "2450.00" },
              "kd-v-001-xl": { available: 2, status: "low_stock", price: "2450.00" },
            },
          },
        },
      },
    }),
  );
  await page.goto("/piece/boxy-tee");
  await expect(page.locator("input[data-size='S']")).toBeDisabled();
  await expect(page.locator("input[data-size='M']")).toBeEnabled();
  await page.locator("label:has(input[data-size='M'])").click();
  await expect(page.locator("[data-stock-note]").first()).toHaveText("2 left in M");
});

test("colour switch shows that colour's sizes only", async ({ page }, info) => {
  test.skip(info.project.name !== "phone", "uses :has() + island");
  await page.goto("/piece/dhaka-overshirt");
  const rust = page.locator("fieldset[data-gi='0']");
  const indigo = page.locator("fieldset[data-gi='1']");
  await expect(rust).toBeVisible();
  await expect(indigo).toBeHidden();
  await page.locator("label[title='Indigo dhaka']").click();
  await expect(indigo).toBeVisible();
  await expect(rust).toBeHidden();
  await expect(indigo.locator("input[data-size='M']")).toBeDisabled(); // indigo M is gone
});

test("Add to Bag → bag → one WhatsApp message with server prices", async ({ page }, info) => {
  test.skip(info.project.name !== "phone", "needs the island");
  const urls = await catchWhatsApp(page);
  await page.goto("/piece/boxy-tee");
  await page.locator("label:has(input[data-size='L'])").click();
  await page.getByRole("button", { name: "Add to Bag" }).click();
  await page.getByRole("button", { name: "Add to Bag" }).click();
  await expect(page.getByRole("link", { name: /Bag 2 pieces/ })).toBeVisible();
  await page.goto("/piece/dhaka-overshirt");
  await page.locator("label:has(input[data-size='L'])").first().click();
  await page.getByRole("button", { name: "Add to Bag" }).click();

  await page.goto("/bag");
  await expect(page.getByText("NPR 11,700")).toBeVisible(); // 2 × 2,450 + 6,800, summed on the server
  await page.getByRole("link", { name: "Or send the bag on WhatsApp" }).click();
  await expect.poll(() => urls.length).toBe(1);
  const text = new URL(urls[0]).searchParams.get("text") ?? "";
  expect(text).toContain("these 2 pieces");
  expect(text).toContain("2 × Boxy tee · Black · size L · NPR 2,450 each");
  expect(text).toContain("Dhaka overshirt · Rust dhaka · size L · NPR 6,800");
});

test("a tampered bag cannot change a price", async ({ page }, info) => {
  test.skip(info.project.name !== "phone", "needs JS");
  await page.goto("/");
  await page.evaluate(() =>
    localStorage.setItem("fs:bag:v1", JSON.stringify([{ piece: "boxy-tee", variant: "kd-v-001-s", quantity: 1, price: "1.00" }])),
  );
  await page.goto("/bag");
  await expect(page.getByText("NPR 2,450").first()).toBeVisible();
  await expect(page.getByText("NPR 1", { exact: true })).toHaveCount(0);
});
