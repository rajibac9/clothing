// What a working shop does when things go right, and when they don't (ADR 0025).
// Runs on Closet Nepal as shipped (:3132, the Rack).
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
  await page.locator("#jackets").evaluate((el) => el.scrollIntoView({ block: "start", behavior: "instant" })); // below the closet
  await expect.poll(() => asked.flat().length).toBeGreaterThan(7); // the opening, then the rail
  await page.waitForTimeout(500);
  expect(asked.find((a) => a.includes("vinyl-trench-coat"))?.length).toBeGreaterThanOrEqual(7); // everybody in the opening at once
  expect(asked.slice(0, 2).flat()).toContain("leather-biker-jacket"); // then the piece in front on the first rail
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
  await expect(page.getByRole("link", { name: /^Checkout$|on WhatsApp/ })).toHaveCount(0);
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
  const href = await page.getByRole("link", { name: "Or send the bag on WhatsApp" }).getAttribute("href");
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
  await expect(page.getByRole("heading", { name: "We can’t find this page." })).toBeVisible();
  await expect(page.locator("img[src='/icon.svg']")).toBeVisible(); // the shop's own mark
  for (const path of ["piece/not-ours", "collection/not-ours", "visit/not-ours"]) {
    await page.goto(HOME + path);
    await expect(page.getByRole("heading", { name: "We can’t find this page." })).toBeVisible();
    await expect(page.locator('meta[name="robots"]').first()).toHaveAttribute("content", /noindex/);
  }
});

test("search, sharing and safety basics answer", async ({ page, request }, info) => {
  test.skip(info.project.name !== "desktop", "once");
  expect(await (await request.get(`${HOME}robots.txt`)).text()).toContain("Disallow: /"); // a demo store
  expect(await (await request.get(`${HOME}sitemap.xml`)).text()).toContain("https://closet-nepal.test/piece/boxy-tee");
  expect((await request.get(`${HOME}icon.svg`)).headers()["content-type"]).toBe("image/svg+xml");
  expect((await request.get(`${HOME}favicon.ico`)).headers()["content-type"]).toBe("image/svg+xml");
  expect((await request.get(`${HOME}media/tenant/x/y.png`)).status()).toBe(404);
  expect((await request.post(`${HOME}api/revalidate`, { data: {} })).status()).toBe(404); // no secret set
  const res = await page.goto(`${HOME}piece/boxy-tee`);
  expect(res?.headers()["x-content-type-options"]).toBe("nosniff");
  expect(res?.headers()["content-security-policy"]).toContain("frame-ancestors 'none'");
  const [ld, crumbs] = JSON.parse((await page.locator('script[type="application/ld+json"]').textContent()) ?? "[]");
  expect(ld.offers).toMatchObject({ price: "2450.00", priceCurrency: "NPR" });
  expect(ld.offers.shippingDetails).toHaveLength(2);
  expect(crumbs.itemListElement.map((/** @type {any} */ c) => c.item)).toEqual(["https://closet-nepal.test/", "https://closet-nepal.test/collection/winter-drop", "https://closet-nepal.test/piece/boxy-tee"]);
  await expect(page.locator('link[rel="canonical"]')).toHaveAttribute("href", "https://closet-nepal.test/piece/boxy-tee");
  await expect(page.locator('meta[property="og:image"]')).toHaveAttribute("content", /^https:\/\/closet-nepal\.test\/assets\//);
});

test("every page tells a search result and a shared link what it is, in its own words", async ({ request }, info) => {
  test.skip(info.project.name !== "desktop", "once");
  const seen = new Set();
  for (const path of ["", "visit", "collection/sports-shoes", "collection/street-rail", "piece/royal-high-top", "piece/boxy-tee"]) {
    const html = await (await request.get(`${HOME}${path}`)).text();
    const tag = (/** @type {RegExp} */ re) => html.match(re)?.[1] ?? "";
    const title = tag(/<title>(.*?)<\/title>/);
    const about = tag(/<meta name="description" content="(.*?)"/);
    expect(title.length, path).toBeGreaterThan(15);
    expect(title.length, path).toBeLessThanOrEqual(65);
    expect(about.length, path).toBeGreaterThan(50);
    expect(about.length, path).toBeLessThanOrEqual(175); // &amp; and the like count here
    expect(seen.has(title) || seen.has(about), path).toBe(false);
    seen.add(title).add(about);
    expect(html.match(/<h1/g), path).toHaveLength(1);
    expect(tag(/rel="canonical" href="(.*?)"/), path).toBe(`https://closet-nepal.test${path && `/${path}`}`);
    for (const name of ["og:title", "og:description", "og:url", "og:site_name"]) expect(html, `${path} ${name}`).toContain(`property="${name}"`);
    if (path !== "visit") expect(html, path).toContain('property="og:image"');
    expect(() => [...html.matchAll(/ld\+json">(.*?)<\/script>/g)].map((m) => JSON.parse(m[1]))).not.toThrow();
    expect(html, "only while developing (ADR 0032)").not.toContain("bis_");
  }
  const cache = async (/** @type {string} */ path) => (await request.get(`${HOME}${path}`)).headers()["cache-control"];
  expect(await cache("assets/samples/stand/royal-high-top.webp")).toContain("max-age=86400");
  expect(await cache("assets/fonts/anek-latin-400.woff2")).toContain("immutable");
  const map = await (await request.get(`${HOME}sitemap.xml`)).text();
  expect(map.match(/<image:loc>https:\/\/closet-nepal\.test\/assets\//g)?.length).toBeGreaterThan(45);
});
