// Buying on the site itself (ADR 0035), to one of the courier's areas with a pin on the map (ADR 0036), in the demo shop (:3132, the build as shipped).
import AxeBuilder from "@axe-core/playwright";
import { expect, test } from "@playwright/test";

const HOME = "http://localhost:3132/";
/** @param {import("@playwright/test").Page} page */
const total = (page) => page.getByRole("complementary", { name: "What you are ordering" });

const TILE = Buffer.from("iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADUlEQVR42mNk+M9QDwADhgGAWjR9awAAAABJRU5ErkJggg==", "base64");
/** OpenStreetMap's server is not for robots: this answers for it. @param {import("@playwright/test").Page} page */
async function maps(page) {
  /** @type {string[]} */
  const asked = [];
  await page.route("https://tile.openstreetmap.org/**", (r) => (asked.push(r.request().url()), r.fulfill({ contentType: "image/png", body: TILE })));
  return asked;
}

/** One satin bomber, at the checkout. @param {import("@playwright/test").Page} page */
async function toCheckout(page) {
  await page.goto(`${HOME}piece/satin-bomber`);
  await page.locator("main form label:has(input[data-size='M'])").first().click();
  await page.getByRole("button", { name: "Buy now" }).first().click();
  await expect(page).toHaveURL(`${HOME}checkout`);
}

/** @param {import("@playwright/test").Page} page */
async function fill(page) {
  await page.getByLabel("Full name").fill("Sita Example");
  await page.getByLabel("Mobile number").fill("981-234 5678");
  await page.getByLabel("Street address or tole").fill("House 4, Hill road");
  await page.getByLabel("Nearest landmark").fill("View tower");
  await page.getByLabel("Email").fill("sita@example.test");
  await page.getByRole("button", { name: "Email me the code" }).click();
  await expect(page.getByText("This is a demo shop, so no email goes out. Your code is 123456.")).toBeVisible();
  await page.getByLabel(/The code we sent/).fill("123456");
}

test("Buy now: from the piece to an order on the site, without leaving it", async ({ page }, info) => {
  test.skip(info.project.name === "phone-nojs", "needs JS");
  await maps(page);
  await page.goto(`${HOME}piece/satin-bomber`);
  const buy = page.locator("main form").first().getByRole("button", { name: "Buy now" });
  await expect(buy).toBeInViewport({ ratio: 1 });
  await buy.click();
  await expect(page.locator("[data-stock-note]").first()).toHaveText("Choose a size");
  await page.locator("main form label:has(input[data-size='M'])").first().click();
  await page.getByRole("button", { name: "Add to Bag" }).first().click();
  await buy.click(); // already in the bag: still one
  await expect(page).toHaveURL(`${HOME}checkout`);
  await expect(page.getByRole("link", { name: "Bag 1 piece" })).toBeVisible();
  await expect(page.getByText("Choose your area first: it decides how you can pay.")).toBeVisible();
  await page.getByLabel("Find your area").fill("satdobat");
  await page.getByRole("option", { name: /^Satdobato/ }).first().click();
  await expect(page.getByLabel("District")).toHaveValue("Lalitpur");
  await expect(page.getByLabel("City or municipality")).toHaveValue("Lalitpur Metropolitan City");
  await expect(page.getByRole("radio", { name: /Cash on delivery/ })).toBeChecked();
  await expect(total(page)).toContainText("NPR 6,600");
  await fill(page);
  await page.getByRole("button", { name: "Place the order · NPR 6,600" }).dblclick();
  await expect(page.getByRole("heading", { name: "We have your order" })).toBeVisible();
  await expect(page).toHaveURL(/\/order\/[0-9a-f-]{36}$/);
  await expect(page.locator("main:visible")).toContainText("Cash to pay on delivery");
  await expect(page.locator("main:visible")).toContainText("nothing was really ordered");
  expect((await new AxeBuilder({ page }).analyze()).violations.map((v) => `${v.id}: ${v.nodes[0]?.html}`)).toEqual([]);
  await page.goto(`${HOME}bag`);
  await expect(page.getByText("Nothing in the bag yet.")).toBeVisible();
});

test("an area without cash on delivery is ordered to on the site too, and paid before it is sent", async ({ page }, info) => {
  test.skip(info.project.name === "phone-nojs", "needs JS");
  await maps(page);
  await page.goto(`${HOME}piece/satin-bomber`);
  await page.locator("main form label:has(input[data-size='M'])").first().click();
  await page.getByRole("button", { name: "Add to Bag" }).first().click();
  await page.goto(`${HOME}bag`);
  const checkout = page.getByRole("link", { name: "Checkout" });
  await expect(checkout).toBeInViewport({ ratio: 1 });
  await checkout.click();
  await expect(page.getByLabel("Area", { exact: true })).toBeDisabled();
  await page.getByLabel("District").selectOption("Kaski");
  await page.getByLabel("Area", { exact: true }).selectOption({ label: "Toripani" });
  await expect(page.getByRole("radio", { name: /Pay before delivery/ })).toBeChecked();
  await expect(page.getByLabel("eSewa")).toBeDisabled();
  await expect(total(page)).toContainText("NPR 6,720") /* Sarangkot costs 220, Pokhara 150 */;
  await fill(page);
  await page.getByRole("button", { name: "Place the order · NPR 6,720" }).click();
  await expect(page.getByText("The shop will call you to confirm it and tell you how to pay", { exact: false })).toBeVisible();
  await expect(page.locator("main:visible")).toContainText("To pay before it is sent");
});

test("the map: nothing is fetched before an area, then the pin goes where the shopper says", async ({ page, context }, info) => {
  test.skip(info.project.name === "phone-nojs", "needs JS");
  const asked = await maps(page);
  await toCheckout(page);
  await page.getByLabel("Full name").waitFor();
  await page.getByLabel("District").selectOption("Kathmandu");
  expect(asked).toEqual([]);
  await page.getByLabel("Area", { exact: true }).selectOption({ label: "Dhumbarahi" });
  const map = page.getByRole("application");
  await map.scrollIntoViewIfNeeded();
  await expect.poll(() => asked.length).toBeGreaterThan(1);
  expect(asked.every((u) => /\/16\/\d+\/\d+\.png$/.test(u))).toBe(true); // it opens on the area itself
  await expect(page.getByRole("link", { name: "© OpenStreetMap contributors" })).toBeVisible();
  expect((await new AxeBuilder({ page }).analyze()).violations.map((v) => `${v.id}: ${v.nodes[0]?.html}`)).toEqual([]);

  const box = /** @type {{ x: number, y: number, width: number, height: number }} */ (await map.boundingBox());
  await page.mouse.move(box.x + 80, box.y + 80);
  await page.mouse.down();
  await page.mouse.move(box.x + 160, box.y + 120, { steps: 6 });
  await page.mouse.up();
  await expect(page.getByText("Pinned. The rider gets this exact spot.")).toBeVisible();
  await page.getByRole("button", { name: "Take the pin away" }).click();
  await expect(page.getByText("Move the map until the pin is on your door.")).toBeVisible();

  await page.getByRole("button", { name: "Use my location" }).click(); // the browser says no
  await expect(page.getByText(/didn’t share your location|could not be found/)).toBeVisible();
  await context.grantPermissions(["geolocation"], { origin: HOME.slice(0, -1) });
  await context.setGeolocation({ latitude: 28.6139, longitude: 77.209, accuracy: 10 });
  await page.getByRole("button", { name: "Use my location" }).click();
  await expect(page.getByText("You seem to be outside Nepal.", { exact: false })).toBeVisible();
  await context.setGeolocation({ latitude: 28.2096, longitude: 83.9856, accuracy: 10 });
  await page.waitForTimeout(100);
  await page.getByRole("button", { name: "Use my location" }).click();
  await expect(page.getByText("This pin is a long way from Kathmandu.", { exact: false })).toBeVisible();
  await context.setGeolocation({ latitude: 27.725001, longitude: 85.340702, accuracy: 10 });
  await page.waitForTimeout(100);
  await page.getByRole("button", { name: "Use my location" }).click();
  await expect(page.getByText("Pinned. The rider gets this exact spot.")).toBeVisible();

  await fill(page);
  const sent = page.waitForRequest("**/api/checkout/place");
  await page.getByRole("button", { name: /^Place the order/ }).click();
  expect((await sent).postDataJSON().address).toMatchObject({ branch: "BASUNDHARA", area: "Dhumbarahi", tole: "House 4, Hill road", pin: [27.725001, 85.340702] });
  await expect(page.getByRole("heading", { name: "We have your order" })).toBeVisible();
});

test("the keys can do all of it: search, choose, and move the pin", async ({ page }, info) => {
  test.skip(info.project.name !== "desktop", "a keyboard");
  await maps(page);
  await toCheckout(page);
  await page.getByLabel("Find your area").pressSequentially("baneswar");
  await expect(page.getByRole("option").first()).toHaveAttribute("aria-selected", "true");
  await page.keyboard.press("ArrowDown");
  await page.keyboard.press("Enter");
  await expect(page.getByLabel("Area", { exact: true })).toHaveValue(/Baneshw?o?/i);
  await page.getByRole("application").focus();
  await page.keyboard.press("ArrowLeft");
  await expect(page.getByText("Pinned. The rider gets this exact spot.")).toBeVisible();
  await page.reload();
  await expect(page.getByLabel("Area", { exact: true })).toHaveValue(/Baneshw?o?/i); // the area is remembered, the pin is not
  await expect(page.getByText("Move the map until the pin is on your door.")).toBeVisible();
});

test("the buttons fit: Buy now leads, WhatsApp stays in reach and is big enough to touch", async ({ page }, info) => {
  test.skip(info.project.name === "phone-nojs", "needs JS");
  for (const path of ["piece/satin-bomber", ""]) {
    await page.goto(HOME + path);
    const form = page.locator("main form:has([data-buy]:not([hidden])):visible").first();
    const boxes = await Promise.all(["Add to Bag", "Buy now", "Order on WhatsApp"].map(async (name) => ({ name, box: await form.getByRole("button", { name }).boundingBox() })));
    for (const { name, box } of boxes) {
      expect(box?.height, name).toBeGreaterThanOrEqual(44);
      expect(box?.width, name).toBeGreaterThanOrEqual(44);
    }
    for (const b of await form.locator("button:visible").all()) expect(await b.evaluate((e) => e.scrollWidth - e.clientWidth)).toBeLessThanOrEqual(1);
    const [add, buy, chat] = boxes.map((b) => b.box);
    expect((add?.x ?? 0) + (add?.width ?? 0)).toBeLessThanOrEqual(buy?.x ?? 0);
    expect((buy?.x ?? 0) + (buy?.width ?? 0)).toBeLessThanOrEqual(chat?.x ?? 0);
    expect(await page.evaluate(() => document.documentElement.scrollWidth - innerWidth)).toBeLessThanOrEqual(0);
  }
});

// tana-bana (:3131) asks for the delivery fee by QR code first; its codes pay themselves
for (const all of [false, true]) {
  test(all ? "paying it all by QR code: nothing is left for the door" : "cash on delivery with the fee first: a code to pay, then an order like any other", async ({ page }, info) => {
    test.skip(info.project.name === "phone-nojs", "needs JS");
    await maps(page);
    await page.goto("http://localhost:3131/piece/dhaka-kurta-set");
    await page.locator("main form label:has(input[type='radio'][data-size]:enabled)").first().click();
    await page.getByRole("button", { name: "Buy now" }).first().click();
    await page.getByLabel("Find your area").fill("satdobat");
    await page.getByRole("option", { name: /^Satdobato/ }).first().click();
    const cash = page.getByRole("radio", { name: /Cash on delivery/ });
    await expect(cash).toBeChecked();
    await expect(cash.locator("..")).toContainText("NPR 150 now for the delivery, by QR code.");
    await expect(total(page)).toContainText("Cash for the rider");
    if (all) await page.getByRole("radio", { name: /Pay now by QR code/ }).check();
    await expect(total(page).getByText("Cash for the rider")).toHaveCount(all ? 0 : 1);
    await fill(page);
    await page.getByRole("button", { name: /^Place the order · NPR [\d,]+, then pay$/ }).click();

    await expect(page.getByRole("heading", { name: "One step left: pay by QR code" })).toBeVisible();
    const code = page.getByRole("img", { name: /^QR code to pay NPR/ });
    await expect(code).toBeVisible();
    if (!all) await expect(code).toHaveAccessibleName("QR code to pay NPR 150");
    // a scanner needs dark on light, and an unbroken quiet edge
    const [ink, ground] = await code.evaluate((svg) => {
      const light = (/** @type {string} */ c) => (c.match(/[\d.]+/g) ?? []).slice(0, 3).reduce((sum, n) => sum + Number(n), 0);
      return [light(getComputedStyle(svg).color), light(getComputedStyle(/** @type {HTMLElement} */ (svg.parentElement)).backgroundColor)];
    });
    expect(ink).toBeLessThan(150);
    expect(ground).toBeGreaterThan(600);
    expect((await new AxeBuilder({ page }).analyze()).violations.map((v) => `${v.id}: ${v.nodes[0]?.html}`)).toEqual([]);
    const saved = page.waitForEvent("download");
    if (info.project.name === "desktop") {
      await page.getByRole("button", { name: "Save the code as a picture" }).click();
      expect((await saved).suggestedFilename()).toMatch(/^DEMO-\d+\.png$/);
    } else saved.catch(() => {});

    await expect(page.getByRole("heading", { name: "We have your order" })).toBeVisible({ timeout: 20_000 });
    const main = page.locator("main:visible");
    await expect(main).toContainText(/Your payment of NPR [\d,]+ has arrived\./);
    await expect(main).toContainText(all ? "Total, paid" : "Cash to pay on delivery");
    if (!all) await expect(main).toContainText("Already paid");
  });
}
