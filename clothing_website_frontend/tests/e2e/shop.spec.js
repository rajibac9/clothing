// What a working shop does when things go right, and when they don't (ADR 0025).
// Runs on Kalo Dhaago as shipped (:3132, the Rack).
import { expect, test } from "@playwright/test";

const HOME = "http://localhost:3132/";

/** @param {import("@playwright/test").Page} page @param {unknown[]} lines */
const fillBag = async (page, lines) => {
  await page.goto(`${HOME}visit`);
  await page.evaluate((l) => localStorage.setItem("fs:bag:v1", JSON.stringify(l)), lines);
};
const TEE = { piece: "boxy-tee", variant: "kd-v-001-l", quantity: 1 };

test("a rail asks for its stock in one request", async ({ page }, info) => {
  test.skip(info.project.name !== "desktop", "once");
  /** @type {string[][]} */
  const asked = [];
  page.on("request", (r) => {
    const u = new URL(r.url());
    if (u.pathname === "/api/storefront/stock") asked.push(u.searchParams.getAll("piece"));
  });
  await page.goto(HOME);
  await expect.poll(() => asked.flat().length).toBeGreaterThan(1);
  await page.waitForTimeout(500);
  expect(asked[0]).toHaveLength(1); // the piece in front, first
  expect(asked.length).toBeLessThanOrEqual(3);
  expect(new Set(asked.flat()).size).toBe(asked.flat().length);
});

test("the stock API: many pieces at once, unknown ones left out, nonsense refused", async ({ request }, info) => {
  test.skip(info.project.name !== "desktop", "once");
  const res = await request.get(`${HOME}api/storefront/stock?piece=boxy-tee&piece=satin-bomber&piece=not-ours`);
  expect(Object.keys((await res.json()).pieces).sort()).toEqual(["boxy-tee", "satin-bomber"]);
  expect(res.headers()["cache-control"]).toBe("no-store");
  expect((await request.get(`${HOME}api/storefront/stock?piece=not-ours`)).status()).toBe(404);
  expect((await request.get(`${HOME}api/storefront/stock?piece=../x`)).status()).toBe(400);
  const many = Array.from({ length: 13 }, (_, i) => `piece=p${i}`).join("&");
  expect((await request.get(`${HOME}api/storefront/stock?${many}`)).status()).toBe(400);
});

test("the bag: changing a quantity keeps the page and the focus, then the server's total arrives", async ({ page }, info) => {
  test.skip(info.project.name !== "phone", "needs JS");
  await fillBag(page, [TEE]);
  await page.goto(`${HOME}bag`);
  await expect(page.getByText("NPR 2,450").first()).toBeVisible();
  const more = page.getByRole("button", { name: "One more" });
  await more.click();
  await expect(page.getByText("Adding it up…")).toHaveCount(0);
  await expect(more).toBeFocused();
  await expect(page.locator("strong")).toHaveText("NPR 4,900");
});

test("the bag never holds more than the shop has, and says why", async ({ page }, info) => {
  test.skip(info.project.name !== "phone", "needs JS");
  await fillBag(page, [{ ...TEE, variant: "kd-v-001-xl", quantity: 5 }]); // two on the shelf
  await page.goto(`${HOME}bag`);
  await expect(page.getByText("Only 2 left, so the bag holds 2.")).toBeVisible();
  await expect(page.locator("strong")).toHaveText("NPR 4,900");
  await expect(page.getByRole("button", { name: "One more" })).toBeDisabled();
  await expect(page.getByRole("link", { name: "Bag 2 pieces" })).toBeVisible();
});

test("a sold-out line says what it was and can be taken out", async ({ page }, info) => {
  test.skip(info.project.name !== "phone", "needs JS");
  await fillBag(page, [{ ...TEE, variant: "kd-v-001-m" }]); // gone
  await page.goto(`${HOME}bag`);
  await expect(page.getByText("Boxy tee, size M sold out since you added it.")).toBeVisible();
  await expect(page.getByRole("link", { name: "Send the bag on WhatsApp" })).toHaveCount(0);
  await page.getByRole("button", { name: "Remove Boxy tee" }).click();
  await expect(page.getByText("Nothing in the bag yet.")).toBeVisible();
});

test("the bag survives the shop's system being down", async ({ page }, info) => {
  test.skip(info.project.name !== "phone", "needs JS");
  let down = true;
  await page.route("**/api/bag/summary", (r) => (down ? r.fulfill({ status: 503, json: { error: "unavailable" } }) : r.continue()));
  await fillBag(page, [TEE]);
  await page.goto(`${HOME}bag`);
  await expect(page.getByText("Your bag is safe")).toBeVisible();
  down = false;
  await page.getByRole("button", { name: "Try again" }).click();
  await expect(page.locator("strong")).toHaveText("NPR 2,450");
  down = true;
  await page.getByRole("button", { name: "One more" }).click();
  await expect(page.getByText("these may be a little old")).toBeVisible(); // still there, still orderable
  const href = await page.getByRole("link", { name: "Send the bag on WhatsApp" }).getAttribute("href");
  expect(new URL(href ?? "").searchParams.get("text")).toContain("2 × Boxy tee");
});

test("Add to Bag stops at the stock, and its message fits the phone's price row", async ({ page }, info) => {
  test.skip(info.project.name !== "phone", "needs the island");
  await page.goto(`${HOME}piece/boxy-tee`);
  await page.locator("label:has(input[data-size='XL'])").click();
  const add = page.getByRole("button", { name: "Add to Bag" });
  for (let i = 0; i < 3; i++) await add.click();
  const note = page.locator("[data-stock-note]");
  await expect(note).toHaveText("All we have in XL");
  await expect(page.getByRole("link", { name: "Bag 2 pieces" })).toBeVisible();
  const [price, message] = [await page.getByText("INCL. VAT").first().boundingBox(), await note.boundingBox()];
  expect(message?.x).toBeGreaterThan((price?.x ?? 0) + (price?.width ?? 0));
  expect((message?.x ?? 0) + (message?.width ?? 0)).toBeLessThanOrEqual(390);
});

test("a page that isn't there is a real page, with and without JavaScript", async ({ page }, info) => {
  test.skip(!["phone", "phone-nojs"].includes(info.project.name), "phone");
  const res = await page.goto(`${HOME}nowhere`);
  expect(res?.status()).toBe(404);
  await expect(page.getByRole("link", { name: "Go to the home page" })).toBeVisible();
  for (const path of ["piece/not-ours", "collection/not-ours", "visit/not-ours"]) {
    await page.goto(HOME + path);
    await expect(page.getByRole("heading", { name: "This isn’t on the rail." })).toBeVisible();
    await expect(page.locator('meta[name="robots"]').first()).toHaveAttribute("content", /noindex/);
  }
});

test("search, sharing and safety basics answer", async ({ page, request }, info) => {
  test.skip(info.project.name !== "desktop", "once");
  expect(await (await request.get(`${HOME}robots.txt`)).text()).toContain("Disallow: /"); // a demo store
  expect(await (await request.get(`${HOME}sitemap.xml`)).text()).toContain("https://kalo-dhaago.test/piece/boxy-tee");
  expect((await request.get(`${HOME}icon.svg`)).headers()["content-type"]).toBe("image/svg+xml");
  expect((await request.get(`${HOME}favicon.ico`)).headers()["content-type"]).toBe("image/svg+xml");
  expect((await request.get(`${HOME}media/tenant/x/y.png`)).status()).toBe(404);
  expect((await request.post(`${HOME}api/revalidate`, { data: {} })).status()).toBe(404); // no secret set
  const res = await page.goto(`${HOME}piece/boxy-tee`);
  expect(res?.headers()["x-content-type-options"]).toBe("nosniff");
  expect(res?.headers()["content-security-policy"]).toContain("frame-ancestors 'none'");
  const ld = JSON.parse((await page.locator('script[type="application/ld+json"]').textContent()) ?? "{}");
  expect(ld.offers).toMatchObject({ price: "2450.00", priceCurrency: "NPR" });
  await expect(page.locator('link[rel="canonical"]')).toHaveAttribute("href", "https://kalo-dhaago.test/piece/boxy-tee");
  await expect(page.locator('meta[property="og:image"]')).toHaveAttribute("content", /^https:\/\/kalo-dhaago\.test\/assets\//);
});
