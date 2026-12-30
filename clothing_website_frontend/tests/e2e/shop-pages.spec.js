// The shop's own pages and its addresses without a "#" (ADR 0043; :3132, the build as shipped).
import AxeBuilder from "@axe-core/playwright";
import { expect, test } from "@playwright/test";

const HOME = "http://localhost:3132/";

test("every piece is on its kind's page, once, with its price", async ({ request }, info) => {
  test.skip(info.project.name !== "desktop", "once");
  const all = await (await request.get(`${HOME}shop`)).text();
  const kinds = [...new Set([...all.matchAll(/href="\/shop\/([a-z]+)"/g)].map((m) => m[1]))];
  expect(kinds).toHaveLength(10);
  /** @type {string[]} */
  const slugs = [];
  for (const kind of kinds) {
    const html = await (await request.get(`${HOME}shop/${kind}`)).text();
    const main = html.slice(html.indexOf("<main"), html.indexOf("</main>"));
    slugs.push(...[...main.matchAll(/href="\/piece\/([a-z0-9-]+)"/g)].map((m) => m[1]));
    expect(main).toContain("CollectionPage");
  }
  expect(slugs).toHaveLength(59);
  expect(new Set(slugs).size).toBe(59);
  const map = await (await request.get(`${HOME}sitemap.xml`)).text();
  for (const path of ["shop", "shop/jackets", "shop/shoes", "delivery"]) expect(map).toContain(`https://closet-nepal.test/${path}</loc>`);
});

test("a kind's page: its count, its prices, the way to the others, and into a piece", async ({ page }, info) => {
  await page.goto(`${HOME}shop/shoes`);
  await expect(page.getByRole("heading", { level: 1 })).toHaveText("Shoes");
  await expect(page.getByText("7 pieces · NPR 6,900–14,900")).toBeVisible();
  const tabs = page.getByRole("navigation", { name: "Kinds of clothes" });
  const here = tabs.locator("[aria-current]");
  await expect(here).toHaveText(/Shoes/);
  if (info.project.name !== "phone-nojs") await expect(here).toBeInViewport({ ratio: 1 }); // a long row on a phone
  expect(await page.evaluate(() => document.documentElement.scrollWidth - innerWidth)).toBeLessThanOrEqual(0);
  if (info.project.name !== "phone-nojs") {
    const axe = await new AxeBuilder({ page }).analyze();
    expect(axe.violations.map((v) => `${v.id}: ${v.nodes.map((x) => x.target).join(" ")}`)).toEqual([]);
  }
  await page.getByRole("link", { name: /Royal high-top/ }).click();
  await expect(page).toHaveURL(`${HOME}piece/royal-high-top`);
  await page.goto(`${HOME}shop/nothing-like-it`);
  await expect(page.getByRole("heading", { name: "We can’t find this page." })).toBeVisible();
});

test("the home and the bar sell; the return window is on its own page", async ({ page }) => {
  await page.goto(HOME);
  await expect(page.locator("body")).not.toContainText("Returns within");
  await expect(page.locator("body")).not.toContainText("Visit the shop");
  await page.goto(`${HOME}delivery`);
  await expect(page.getByRole("main")).toContainText("Returns within 7 days");
});

test("delivery and returns: what the shop itself says", async ({ page }, info) => {
  await page.goto(`${HOME}visit`);
  await page.getByRole("contentinfo").getByRole("link", { name: "Delivery and returns" }).click();
  await expect(page).toHaveURL(`${HOME}delivery`);
  const main = page.getByRole("main");
  await expect(main).toContainText("Kathmandu Valley");
  await expect(main).toContainText("Returns within 7 days");
  if (info.project.name === "phone-nojs") return;
  const axe = await new AxeBuilder({ page }).analyze();
  expect(axe.violations.map((v) => `${v.id}: ${v.nodes.map((x) => x.target).join(" ")}`)).toEqual([]);
});

test("no address carries a #: links on the page scroll, old addresses are tidied", async ({ page }, info) => {
  await page.goto(HOME);
  if (info.project.name === "phone-nojs") {
    // without JavaScript a kind is its own page
    await page.getByRole("navigation", { name: "Kinds of clothes" }).getByRole("link", { name: "Shirts" }).click();
    await expect(page).toHaveURL(`${HOME}shop/shirts`);
    return;
  }
  expect(await page.locator("a[href*='#']").evaluateAll((all) => all.map((a) => a.getAttribute("href")))).toEqual(["#main", "#main"]); // skip link, and back to the top
  await expect(page.locator("[data-looks]")).toHaveAttribute("data-live", "");
  await page.locator("[data-looks]").getByRole("link", { name: "See everything" }).click();
  await expect(page.locator("#jackets")).toBeInViewport({ ratio: 0.5 });
  await expect(page).toHaveURL(HOME);
  await page.goto(`${HOME}#shirts`);
  await expect(page.locator("#shirts")).toBeInViewport();
  await expect(page).toHaveURL(HOME);
  // from another page, where the home is only kept in memory, a kind is its own page
  await page.getByRole("contentinfo").getByRole("link", { name: "Delivery and returns" }).click();
  await expect(page).toHaveURL(`${HOME}delivery`);
  await page.getByRole("button", { name: "Shop", exact: true }).click();
  await page.locator("#shop-menu").getByRole("link", { name: /^Jackets/ }).click();
  await expect(page).toHaveURL(`${HOME}shop/jackets`);
});

test("the logo: the mark and the name in English, on every page, and in the browser's tab", async ({ page, request }, info) => {
  for (const path of ["", "bag", "shop", "visit"]) {
    await page.goto(HOME + path);
    const logo = page.getByRole("banner").first().getByRole("link", { name: "Closet Nepal", exact: true });
    await expect(logo).toBeInViewport({ ratio: 1 });
    await expect(logo).toHaveText("Closet Nepal");
    await expect(logo.locator("[data-mark]")).toBeVisible();
  }
  if (info.project.name !== "desktop") return;
  expect(await (await request.get(`${HOME}icon.svg`)).text()).toContain("<path");
});
