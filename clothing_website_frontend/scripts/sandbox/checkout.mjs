#!/usr/bin/env node
/**
 * Ordering on the site, on the real backend, in a real browser: bag, the
 * courier's area and a pin on the map, emailed code, order; the stock is held, staff accept it, the shopper's page
 * says so; Buy now to an area that pays before delivery; and an owner's price
 * change reaches the page by itself.
 * Needs `npm run sandbox`, and `npm run build:sandbox && npm run start:sandbox`.
 *   node scripts/sandbox/checkout.mjs [folder for screenshots]
 */

import { chromium } from "@playwright/test";
import AxeBuilder from "@axe-core/playwright";
import { mkdirSync, readdirSync, readFileSync } from "node:fs";
import { join, resolve } from "node:path";
import { parseEnv } from "node:util";

const DIR = resolve(import.meta.dirname, "../../.sandbox");
const SHOTS = process.argv[2];
if (SHOTS) mkdirSync(SHOTS, { recursive: true });
const erp = /** @type {Record<string, string>} */ (parseEnv(readFileSync(join(DIR, "erp.env"), "utf8")));
const SITE = "http://localhost:3044";
const PIECE = "rani-pink";
let failed = 0;
const check = (/** @type {string} */ what, /** @type {unknown} */ ok, /** @type {unknown} */ detail = "") => {
  if (!ok) failed++;
  console.log(`${ok ? "✓" : "✗"} ${what}${detail === "" ? "" : `  (${detail})`}`);
};

/** The newest email to someone that matches. @param {string} to @param {RegExp} re */
async function mail(to, re) {
  for (let i = 0; i < 40; i++) {
    const files = readdirSync(join(DIR, "mail")).sort().reverse();
    for (const f of files) {
      const text = readFileSync(join(DIR, "mail", f), "utf8");
      const found = text.includes(`To: ${to}`) && re.exec(text);
      if (found) return found;
    }
    await new Promise((go) => setTimeout(go, 250));
  }
  return null;
}

/** @param {() => Promise<unknown>} fn */
async function until(fn) {
  for (const end = Date.now() + 10_000; Date.now() < end; await new Promise((go) => setTimeout(go, 200))) if (await fn().catch(() => false)) return true;
  return false;
}

let token = "";
/** @param {string} path @param {unknown} [body] @param {string} [method] @returns {Promise<any>} */
async function staff(path, body, method = body ? "POST" : "GET") {
  const r = await fetch(`${erp.DJANGO_API_BASE_URL}/${path}`, {
    method,
    headers: { "Content-Type": "application/json", "X-Tenant-ID": erp.ERP_TENANT_ID, ...(token ? { Authorization: `Bearer ${token}` } : {}) },
    body: body ? JSON.stringify(body) : undefined,
  });
  const j = await r.json();
  if (!r.ok) throw new Error(`${path} ${r.status} ${JSON.stringify(j)}`);
  return j.data ?? j;
}
token = (await staff("auth/login/", { email: "owner@closet-nepal.test", password: JSON.parse(readFileSync(join(DIR, "secrets.json"), "utf8")).owner })).access;

const browser = await chromium.launch({ channel: "chrome" });
const DOOR = { latitude: 27.678901, longitude: 85.321002 };
const context = await browser.newContext({ viewport: { width: 390, height: 780 }, isMobile: true, hasTouch: true, geolocation: { ...DOOR, accuracy: 10 }, permissions: ["geolocation"] });
/** OpenStreetMap's server is not for robots: this answers for it. */
const noTiles = (/** @type {import("@playwright/test").BrowserContext} */ c) =>
  c.route("https://tile.openstreetmap.org/**", (r) => r.fulfill({ contentType: "image/svg+xml", body: '<svg xmlns="http://www.w3.org/2000/svg" width="256" height="256"><path d="M0 0H256V256" fill="none" stroke="#999"/></svg>' }));
await noTiles(context);
const page = await context.newPage();
/** @type {string[]} */
const wrong = [];
page.on("pageerror", (e) => wrong.push(String(e)));
page.on("response", (r) => r.status() >= 500 && wrong.push(`${r.status()} ${new URL(r.url()).pathname}`));
const main = () => page.locator("main:visible").innerText();
const shot = async (/** @type {string} */ name) => {
  if (!SHOTS) return;
  await page.screenshot({ path: join(SHOTS, `${name}-phone.png`), fullPage: true });
  await page.setViewportSize({ width: 1440, height: 900 });
  await page.screenshot({ path: join(SHOTS, `${name}-wide.png`), fullPage: true });
  await page.setViewportSize({ width: 390, height: 780 });
};
const accessible = async (/** @type {string} */ what) => {
  const { violations } = await new AxeBuilder({ page }).analyze();
  check(`${what} is accessible`, violations.length === 0, violations.map((v) => `${v.id}: ${v.nodes[0].target}`).join("; "));
};
const left = async () => {
  const { pieces } = await (await fetch(`${SITE}/api/storefront/stock?piece=${PIECE}`)).json();
  return pieces[PIECE].variants[variant].available;
};

await page.goto(`${SITE}/piece/${PIECE}`);
const photos = page.locator("main img");
check("every photo loaded", (await photos.evaluateAll((all) => all.filter((i) => /** @type {any} */ (i).complete && !(/** @type {any} */ (i).naturalWidth)).length)) === 0);
const chosen = page.locator("label:has(input[data-size='M'])");
const variant = (await chosen.locator("input").getAttribute("data-variant")) ?? "";
const before = await left();
await chosen.click();
await page.getByRole("button", { name: "Add to Bag" }).click();

await page.goto(`${SITE}/bag`);
await page.getByText("Delivery is added at checkout, by area.").waitFor();
check("WhatsApp is still there, second", (await page.getByRole("link", { name: "Or send the bag on WhatsApp" }).count()) === 1);
await shot("bag");
await page.getByRole("link", { name: "Checkout" }).click();

await page.waitForURL("**/checkout");
await page.getByLabel("Find your area").fill("patan dhoka");
await page.getByRole("option", { name: /^PATAN DHOKA/i }).first().click();
await page.getByText("NPR 3,550.50").first().waitFor({ timeout: 10_000 });
check("searching an area fills in its district, and its fee is in the total", (await page.getByLabel("District").inputValue()) === "Lalitpur");
await page.getByRole("button", { name: "Use my location" }).click();
await page.getByText("Pinned. The rider gets this exact spot.").waitFor();
check("Use my location drops the pin", true);
check("eSewa is shown, and can't be chosen", (await page.getByLabel("eSewa").isDisabled()) && (await main()).includes("Coming soon"));
await shot("checkout");
await accessible("the order form");

const email = `shopper-${Date.now()}@example.test`;
await page.getByLabel("Full name").fill("Sita Example");
await page.getByLabel("Mobile number").fill("12345");
await page.getByLabel("Street address or tole").fill("House 4, Hill road");
await page.getByLabel("City or municipality").fill("Lalitpur");
await page.getByLabel("Ward number").fill("3");
await page.getByLabel("Nearest landmark").fill("Patan Dhoka gate");
await page.getByLabel("Email").fill(email);
await page.getByRole("button", { name: "Email me the code" }).click();
const code = page.getByLabel(/The code we sent/);
await code.waitFor();
check("the code box has the focus", await code.evaluate((b) => document.activeElement === b));
const sent = (await mail(email, /Your code to order from .* is (\d{6})/))?.[1] ?? "";
check("a six-digit code arrives by email", sent);

const place = page.getByRole("button", { name: /^Place the order/ });
await code.fill(sent === "000000" ? "111111" : "000000");
await place.click();
await page.getByText("That code is wrong or has expired.").waitFor();
check("a wrong code is refused, in words", true);
await code.fill(sent);
await place.click();
await page.getByText("Enter a Nepali mobile number").waitFor();
check("a bad phone number is marked on its own box, which gets the focus", await page.getByLabel("Mobile number").evaluate((b) => document.activeElement === b && b.getAttribute("aria-invalid") === "true"));
await shot("checkout-code");
await page.getByLabel("Mobile number").fill("981-234 5678");
await place.dblclick();

await page.waitForURL("**/order/*", { timeout: 15_000 });
await page.getByRole("heading", { name: "We have your order" }).waitFor();
const url = page.url();
check("the order has its own page", /\/order\/[0-9a-f-]{36}$/.test(url));
check("with what to pay, and no phone or address on it", (await main()).includes("NPR 3,550.50") && !/98123|Patan Dhoka|Hill road|27\.6789|Sita/i.test(await page.content()));
await shot("order");
await accessible("the order page");
check("the bag is empty again", (await page.evaluate(() => localStorage.getItem("fs:bag:v1"))) === "[]");
check("one piece is held for it, not two", (await left()) === before - 1, `${before} → ${await left()}`);
check("the email links to that page", await mail(email, new RegExp(`/order/${url.split("/").at(-1)}`)));

const waiting = (await staff("online-orders/?waiting=true")).results.filter((/** @type {any} */ o) => o.email === email);
check("staff see one order, with the phone to call and where it goes", waiting.length === 1 && waiting[0].phone === "9812345678" && waiting[0].shipping_address.district === "Lalitpur", waiting[0]?.order_number);
const to = waiting[0].shipping_address;
check("and the exact spot the shopper pinned", to.area.toUpperCase() === "PATAN DHOKA" && to.branch === "PATAN" && Number(to.latitude) === DOOR.latitude && Number(to.longitude) === DOOR.longitude, `${to.latitude}, ${to.longitude}`);
await staff(`online-orders/${waiting[0].id}/accept/`, {});
await page.reload();
await page.getByRole("heading", { name: "Your order is confirmed" }).waitFor();
check("staff accept it: the shopper's page says so", true);
for (const o of (await staff("online-orders/?search=example.test")).results) if (["received", "accepted"].includes(o.stage)) await staff(`online-orders/${o.id}/decline/`, {});
await page.reload();
await page.getByRole("heading", { name: "This order was cancelled" }).waitFor();
check("staff cancel it: the shopper's page says so, and the piece is back on sale", (await left()) >= before, await left());
const other = await (await fetch(`${SITE}/order/00000000-0000-4000-8000-000000000000`)).text();
check("somebody else's guess finds nothing", other.includes("find that order"));
check("another website's page can't order here", (await fetch(`${SITE}/api/checkout/email`, { method: "POST", headers: { Origin: "https://evil.test" }, body: JSON.stringify({ email }) })).status === 403);

// Buy now, to an area that pays before it is sent
await page.goto(`${SITE}/piece/${PIECE}`);
await chosen.click();
await page.getByRole("button", { name: "Buy now" }).click();
await page.waitForURL("**/checkout");
await page.getByLabel("District").selectOption("Kaski");
await page.getByLabel("Area", { exact: true }).selectOption({ label: "Toripani" });
check("Buy now opens the checkout, and an area without cash on delivery pays before delivery", await until(async () => page.getByLabel("Pay before delivery").isChecked()));
check("the courier's own price for a dear area is what the shopper pays", await until(async () => (await main()).includes("NPR 3,670.50")), "3,450.50 + 220");
const second = `advance-${email}`;
await page.getByLabel("Full name").fill("Hari Example");
await page.getByLabel("Mobile number").fill("9812345678");
await page.getByLabel("Street address or tole").fill("Hill road");
await page.getByLabel("Nearest landmark").fill("View tower");
await page.getByLabel("Email").fill(second);
await page.getByRole("button", { name: "Email me the code" }).click();
await code.waitFor();
await code.fill((await mail(second, /Your code to order from .* is (\d{6})/))?.[1] ?? "");
await place.click();
await page.waitForURL("**/order/*", { timeout: 15_000 });
await page.getByRole("heading", { name: "We have your order" }).waitFor();
check("the order page says it is paid before it is sent", (await main()).includes("To pay before it is sent"));
await shot("order-advance");
check("the email says the shop tells them how to pay", await mail(second, /tell you how to pay/));
const [advance] = (await staff("online-orders/?waiting=true")).results.filter((/** @type {any} */ o) => o.email === second);
check("staff see that it is paid in advance, and not paid yet", advance?.payment_method === "advance" && advance.paid === false);
await staff(`online-orders/${advance.id}/decline/`, {});
check("cancelled before paying: the email says nothing was charged", await mail(second, /You have not been charged/));

// nobody signals anything here: the backend's own worker tells the site
const product = (await staff("products/?search=Rani")).results[0];
const price = async () => /NPR \d+(?:,\d+)*(?:\.\d+)?/.exec(await (await fetch(`${SITE}/piece/${PIECE}`)).text())?.[0];
const seen = async (/** @type {string} */ want) => {
  const t = Date.now();
  while ((await price()) !== want && Date.now() - t < 30_000) await new Promise((go) => setTimeout(go, 300));
  return { ok: (await price()) === want, ms: Date.now() - t };
};
await staff(`products/${product.id}/`, { selling_price: "2999.00" }, "PATCH");
const { ok, ms } = await seen("NPR 2,999");
check("the owner's new price reaches the page by itself", ok, `${ms} ms`);
await staff(`products/${product.id}/`, { selling_price: "3450.50" }, "PATCH");
check("and back", (await seen("NPR 3,450.50")).ok);

check("no page error and no 5xx along the way", wrong.length === 0, wrong.join("; "));
await browser.close();
process.exit(failed ? 1 : 0);
