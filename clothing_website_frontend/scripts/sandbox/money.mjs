#!/usr/bin/env node
/**
 * Where the money goes, on the real backend, in a real browser: the owner
 * switches QR payment on, a shopper pays the delivery fee by QR, staff cancel
 * and are told to send it back; an order typed in from a chat goes out with the
 * courier, the courier's statement pays it, and the shop is paid (ADR 0037–0039).
 * Needs `npm run sandbox`, and `npm run build:sandbox && npm run start:sandbox`.
 * Starts the admin app itself. Fonepay and the courier are this computer's own.
 *   node scripts/sandbox/money.mjs [folder for screenshots]
 */

import { chromium } from "@playwright/test";
import AxeBuilder from "@axe-core/playwright";
import { spawn } from "node:child_process";
import { mkdirSync, readdirSync, readFileSync } from "node:fs";
import { join, resolve } from "node:path";
import { parseEnv } from "node:util";

/** A page in the admin app's menu. Its group may be closed. */
async function openMenu(page, group, name) {
  const menu = page.getByRole("navigation");
  // A count may follow the name: "Website Orders 1 waiting for a call".
  const head = menu.getByRole("button", { name: new RegExp(`^${group}`) });
  if ((await head.getAttribute("aria-expanded")) !== "true") await head.click();
  await menu.getByRole("link", { name: new RegExp(`^${name}( \\d|$)`) }).click();
}

const DIR = resolve(import.meta.dirname, "../../.sandbox");
const ADMIN = resolve(import.meta.dirname, "../../../clothing/clothing_admin_frontend");
const APP = "http://localhost:5175";
const SITE = "http://localhost:3044";
const SHOTS = process.argv[2];
if (SHOTS) mkdirSync(SHOTS, { recursive: true });
const erp = /** @type {Record<string, string>} */ (parseEnv(readFileSync(join(DIR, "erp.env"), "utf8")));
const { owner: PASSWORD } = JSON.parse(readFileSync(join(DIR, "secrets.json"), "utf8"));
const RUN = String(Date.now()).slice(-7);
let failed = 0;
const check = (/** @type {string} */ what, /** @type {unknown} */ ok, /** @type {unknown} */ detail = "") => {
  if (!ok) failed++;
  console.log(`${ok ? "✓" : "✗"} ${what}${detail === "" ? "" : `  (${detail})`}`);
};
/** @param {() => Promise<unknown>} fn @param {number} [ms] */
async function until(fn, ms = 15_000) {
  for (const end = Date.now() + ms; Date.now() < end; await new Promise((go) => setTimeout(go, 250))) if (await fn().catch(() => false)) return true;
  return false;
}
/** The newest email to someone that matches. @param {string} to @param {RegExp} re */
async function mail(to, re) {
  /** @type {RegExpExecArray | null} */
  let found = null;
  await until(async () => {
    for (const f of readdirSync(join(DIR, "mail")).sort().reverse()) {
      const text = readFileSync(join(DIR, "mail", f), "utf8").replaceAll("=\n", "");
      if (text.includes(`To: ${to}`) && (found = re.exec(text))) return true;
    }
    return false;
  });
  return /** @type {RegExpExecArray | null} */ (found);
}
let token = "";
/** @param {string} path @param {unknown} [body] @param {string} [method] @returns {Promise<any>} */
async function staff(path, body, method = body ? "POST" : "GET") {
  const r = await fetch(`${erp.DJANGO_API_BASE_URL}/${path}`, {
    method, body: body ? JSON.stringify(body) : undefined,
    headers: { "Content-Type": "application/json", "X-Tenant-ID": erp.ERP_TENANT_ID, ...(token && { Authorization: `Bearer ${token}` }) },
  });
  const j = await r.json();
  if (!r.ok) throw new Error(`${path} ${r.status} ${JSON.stringify(j)}`);
  return j.data ?? j;
}
const bank = (/** @type {object} */ body) => fetch("http://127.0.0.1:8046/set", { method: "POST", body: JSON.stringify(body) });
const courier = (/** @type {object} */ body) => fetch("http://127.0.0.1:8045/set", { method: "POST", headers: { Authorization: "token key:secret" }, body: JSON.stringify(body) });

const vite = spawn(process.execPath, [join(ADMIN, "node_modules/vite/bin/vite.js"), "--port", "5175", "--strictPort"], {
  cwd: ADMIN, stdio: "ignore", env: { ...process.env, VITE_API_BASE_URL: erp.DJANGO_API_BASE_URL.replace("127.0.0.1", "localhost") },
});
const browser = await chromium.launch({ channel: "chrome" });
/** @type {string[]} */
const wrong = [];
const watched = async (/** @type {import("@playwright/test").BrowserContextOptions} */ options) => {
  const context = await browser.newContext(options);
  await context.route("https://tile.openstreetmap.org/**", (r) => r.fulfill({ contentType: "image/svg+xml", body: '<svg xmlns="http://www.w3.org/2000/svg" width="256" height="256"/>' }));
  const page = await context.newPage();
  page.setDefaultTimeout(15_000);
  page.on("pageerror", (e) => wrong.push(String(e)));
  page.on("response", (r) => r.status() >= 500 && wrong.push(`${r.status()} ${r.url()}`));
  return page;
};
const accessible = async (/** @type {import("@playwright/test").Page} */ page, /** @type {string} */ what, inside = "main") => {
  await page.waitForTimeout(300); // a button fading in has half its contrast
  const { violations } = await new AxeBuilder({ page }).include(inside).analyze();
  check(`${what} is accessible`, violations.length === 0, violations.map((v) => `${v.id}: ${v.nodes.map((n) => n.target).slice(0, 3)}`).join("; "));
};

let variant = "";
try {
  if (!(await until(async () => (await fetch(APP)).ok, 30_000))) throw new Error("the admin app did not start");
  await bank({ down: false, everyone_pays: false });
  const page = await watched({ viewport: { width: 1360, height: 900 } });
  const main = page.locator("main");
  const dialog = page.getByRole("dialog");
  const shot = async (/** @type {string} */ name) => {
    if (!SHOTS) return;
    await page.setViewportSize({ width: 1360, height: Math.max(900, await main.evaluate((m) => m.scrollHeight + 80)) });
    await page.screenshot({ path: join(SHOTS, `${name}.png`) });
    await page.setViewportSize({ width: 1360, height: 900 });
  };
  const login = async (/** @type {string} */ email) => {
    await page.goto(`${APP}/login`);
    await page.context().clearCookies();
    await page.evaluate(() => localStorage.clear());
    await page.goto(`${APP}/login`);
    await page.getByLabel("Email").fill(email);
    await page.locator("input[type=password]").fill(PASSWORD);
    await page.locator("button[type=submit]").click();
    await page.waitForURL("**/app**");
    await page.getByRole("navigation").first().waitFor();
  };
  token = (await staff("auth/login/", { email: "owner@kalo-dhaago.test", password: PASSWORD })).access;
  await staff("settings/website/", { payments: { online: false, advance: "none" } }, "PATCH");

  // the owner switches it on
  await login("owner@kalo-dhaago.test");
  await page.goto(`${APP}/app/ecommerce/website`);
  const qr = page.getByRole("switch", { name: "Shoppers can pay by QR" });
  const fee = page.getByRole("switch", { name: "Ask for the delivery fee first on cash orders" });
  await qr.waitFor();
  check("the delivery fee can't be asked for without QR payment", await fee.isDisabled());
  await qr.click();
  await fee.click();
  await page.getByRole("button", { name: "Save changes" }).click();
  await page.getByText("Saved. The website updates").first().waitFor();
  await shot("qr-settings");

  // a shopper pays the delivery fee
  const stock = async () => (await (await fetch(`${SITE}/api/storefront/stock?piece=rani-pink`)).json()).pieces["rani-pink"].variants;
  const shopper = await watched({ viewport: { width: 390, height: 780 }, hasTouch: true });
  const theirs = shopper.locator("main:visible");
  await shopper.goto(`${SITE}/piece/rani-pink`);
  const size = shopper.locator("main form label:has(input[data-variant]:enabled)").first();
  variant = (await size.locator("input").getAttribute("data-variant")) ?? "";
  const before = (await stock())[variant].available;
  await size.click();
  await shopper.getByRole("button", { name: "Buy now" }).first().click();
  await shopper.getByLabel("Find your area").fill("patan dhoka");
  await shopper.getByRole("option", { name: /^PATAN DHOKA/i }).first().click();
  const cash = shopper.getByRole("radio", { name: /Cash on delivery/ });
  await cash.waitFor();
  check("at checkout: cash, with the fee first, or all of it by QR", (await cash.isChecked()) && (await shopper.getByRole("radio", { name: /Pay now by QR code/ }).count()) === 1 && /NPR 100 now for the delivery, by QR code\. NPR 3,450\.50 to the rider/.test(await theirs.innerText()));
  const email = `money-${RUN}@example.test`;
  await shopper.getByLabel("Full name").fill("Maya Example");
  await shopper.getByLabel("Mobile number").fill("9841234567");
  await shopper.getByLabel("Street address or tole").fill("House 9");
  await shopper.getByLabel("City or municipality").fill("Lalitpur");
  await shopper.getByLabel("Nearest landmark").fill("Water tank");
  await shopper.getByLabel("Email").fill(email);
  if (SHOTS) await shopper.screenshot({ path: join(SHOTS, "pay-choice.png"), fullPage: true });
  await shopper.getByRole("button", { name: "Email me the code" }).click();
  await shopper.getByLabel(/The code we sent/).fill((await mail(email, /Your code to order from .* is (\d{6})/))?.[1] ?? "");
  await shopper.getByRole("button", { name: /^Place the order · NPR 3,550\.50, then pay$/ }).click();
  await shopper.getByRole("img", { name: "QR code to pay NPR 100" }).waitFor();
  check("the order waits, with a code for the delivery fee only", (await theirs.innerText()).includes("One step left: pay by QR code"));
  if (SHOTS) await shopper.screenshot({ path: join(SHOTS, "pay-qr.png"), fullPage: true });
  await accessible(shopper, "the page with the code", "body");
  check("its piece is kept while they pay", (await stock())[variant].available === before - 1);
  const mine = async (/** @type {string} */ filter) => (await staff(`online-orders/?${filter}`)).results.find((/** @type {any} */ o) => o.email === email);
  check("staff are not asked to call before it is paid", !(await mine("waiting=true")) && !!(await mine("unpaid=true")));
  await bank({ everyone_pays: true });
  await shopper.getByRole("heading", { name: "We have your order" }).waitFor({ timeout: 30_000 });
  await bank({ everyone_pays: false });
  const after = (await theirs.innerText()).replaceAll("\n", " ");
  check("paid: the page changes by itself and says what is left", /Your payment of NPR 100 has arrived\./.test(after) && /Cash to pay on delivery\s+NPR 3,450\.50/.test(after));
  if (SHOTS) await shopper.screenshot({ path: join(SHOTS, "pay-done.png"), fullPage: true });
  check("and only now the email goes out", await mail(email, /\/order\/[0-9a-f-]{36}/));

  await page.goto(`${APP}/app/ecommerce/orders`);
  const row = page.getByRole("row").filter({ hasText: "Maya Example" });
  const find = async (/** @type {string} */ tab) => {
    await page.getByRole("tab", { name: tab }).or(page.getByRole("button", { name: tab, exact: true })).first().click();
    await page.getByPlaceholder(/Name, phone/).fill(email);
    return until(async () => (await row.count()) === 1);
  };
  check("staff see it, waiting for a call", await find("Waiting for a call").catch(() => false));
  await row.click();
  await dialog.getByText("Already paid").waitFor();
  const seen = (await dialog.innerText()).replaceAll("\n", " ");
  check("with what is paid and what the rider collects", /To collect in cash\s+Rs\s?3,450\.50/.test(seen) && seen.includes("so the pieces stay theirs"), /To collect.{0,20}/.exec(seen)?.[0]);
  await shot("paid-fee");
  await accessible(page, "the paid order", "[role=dialog]");
  await dialog.getByRole("button", { name: "Cancel order" }).click();
  await page.getByRole("button", { name: "Cancel the order" }).click();
  await dialog.getByText(/^Send Rs.100.* back$/).waitFor();
  check("cancelled: staff are told to send the money back", true);
  await page.keyboard.press("Escape");
  check("and it has a list of its own until they have", await find("Money to send back"));
  await shot("send-back");
  await shopper.reload();
  check("the shopper is told so too", await until(async () => (await theirs.innerText()).includes("The shop returns the NPR 100 you paid.")));
  await staff("settings/website/", { payments: { online: false, advance: "none" } }, "PATCH");

  // an order from a chat, start to finish
  await page.goto(`${APP}/app/sales/chat`);
  await page.getByRole("group", { name: "Where did they order?" }).getByText("Instagram").click();
  await page.getByLabel(/Mobile number/).fill("984-123 4567");
  const known = page.getByRole("button", { name: "Use these details" });
  await known.waitFor();
  check("a known number: who it is, and that they cancelled before", /Maya Example: \d+ orders?.*\d+ cancelled/.test(await main.innerText()));
  await known.click();
  check("one press fills in the name and the address", (await page.getByLabel(/^Name/).inputValue()) === "Maya Example" && (await page.getByLabel(/Street or tole/).inputValue()) === "House 9");
  await page.getByRole("button", { name: "Change the area" }).click();
  await page.getByLabel(/^Area/).fill("patan dho");
  await page.getByLabel(/^Area/).press("Enter");
  await page.getByPlaceholder(/Search style name/).fill("Rani");
  await page.getByRole("button", { name: /Rani pink/ }).first().click();
  const pick = page.getByRole("button", { name: /RANI-/ });
  await pick.first().waitFor();
  const left = await stock();
  const sizes = (await staff("products/?search=Rani")).results[0];
  const rows = (await staff(`variants/?product=${sizes.id}&page_size=50`).catch(() => staff(`products/${sizes.id}/variants/`))).results;
  const sellable = rows.find((/** @type {any} */ v) => left[v.id]?.available > 0);
  variant = sellable.id;
  await page.getByRole("button", { name: new RegExp(sellable.sku) }).click();
  const total = main.getByText("Cash for the rider").locator("xpath=following-sibling::dd[1]");
  check("the area's fee and the price are filled in", await until(async () => /3,550\.50/.test(await total.innerText())), await total.innerText());
  await shot("chat-order");
  await accessible(page, "the chat order form");
  const chats = (await staff("sales-orders/?source=instagram")).results.length;
  await page.getByRole("button", { name: "Make the order" }).dblclick();
  await page.getByText("The pieces are reserved.", { exact: false }).waitFor();
  const made = (await staff("sales-orders/?source=instagram")).results;
  check("pressed twice: one order, marked as Instagram", made.length === chats + 1 && made[0]?.source_label === "Instagram" && (await main.innerText()).includes(made[0].order_number), made[0]?.order_number);
  const book = page.getByRole("button", { name: "Book with Pick & Drop" });
  await until(async () => book.isEnabled());
  await book.click();
  const parcel = main.getByRole("region", { name: "Parcel" });
  await parcel.getByText("Booked", { exact: true }).waitFor();
  const number = /PND-\d+/.exec(await parcel.innerText())?.[0] ?? "";
  check("the rider is booked from the same screen", number, number);
  await shot("chat-order-made");
  await parcel.getByRole("button", { name: "The rider has it" }).click();
  await parcel.getByText("On the way", { exact: true }).waitFor();
  await courier({ orders: { [number]: "Delivered" } });
  await parcel.getByRole("button", { name: "Ask where it is" }).click();
  await parcel.getByText("Delivered", { exact: true }).waitFor();

  await page.goto(`${APP}/app/ecommerce/cash`);
  await main.getByText(number, { exact: false }).first().waitFor();
  check("the shop sees that the courier has its cash", (await main.getByRole("row").filter({ hasText: number }).innerText()).includes("3,550.50"));
  check("an owner can't enter statements", (await page.getByText("Enter a statement").count()) === 0);
  await shot("cash-shop");
  await accessible(page, "the shop's courier cash");

  // the platform enters what the courier paid, and passes it on
  await login("platform@sandbox.test");
  await page.goto(`${APP}/app/shops`);
  const open = page.getByRole("row").filter({ hasText: "Kalo Dhaago" }).getByRole("button");
  await open.waitFor();
  if ((await open.innerText()) === "Open") await open.click();
  await openMenu(page, "Delivery", "Courier Cash");
  await page.getByRole("tab", { name: "Enter a statement" }).or(page.getByRole("button", { name: "Enter a statement" })).first().click();
  await page.getByRole("checkbox", { name: number }).waitFor();
  await page.getByLabel(/Statement or transfer number/).fill(`ST-${RUN}`);
  await page.getByLabel("Paste their list").fill(`1\t${number}\tMaya Example\t3550.50\n2\tPND-999999\tSomebody else\t100`);
  check("pasting their list ticks the parcel it names, and no other", (await page.getByRole("checkbox", { name: number }).isChecked()) && (await page.locator("tbody input:checked").count()) === 1);
  const net = (await main.getByText(/They should have paid/).innerText()).replaceAll("\n", " ");
  await shot("statement");
  await accessible(page, "the statement form");
  await page.getByRole("button", { name: "Check and record" }).click();
  await page.getByRole("button", { name: "Yes, record it" }).click();
  await page.getByRole("button", { name: "I paid them" }).first().waitFor();
  const [paid] = (await staff(`payments/?search=${made[0].order_number}`)).results;
  check("the order is paid by the statement", paid.sales_order_id === made[0].id && paid.status === "paid" && Number(paid.remaining_amount) === 0, net);
  await shot("pay-shops");
  await page.getByRole("button", { name: "I paid them" }).first().click();
  await dialog.getByLabel(/Bank transfer number/).fill(`TR-${RUN}`);
  await dialog.getByRole("button", { name: "Record the payment" }).click();
  await dialog.waitFor({ state: "hidden" });
  check("the shop is paid, and nothing is left to pass on", await until(async () => (await main.innerText()).includes("Every shop has been paid.") && (await main.innerText()).includes(`TR-${RUN}`)));

  await login("owner@kalo-dhaago.test");
  await page.goto(`${APP}/app/ecommerce/cash`);
  check("the owner sees the payment", await until(async () => (await main.innerText()).includes(`TR-${RUN}`)));
  await page.goto(`${APP}/app/reports`);
  await page.getByRole("tab", { name: "Sales", exact: true }).or(page.getByRole("button", { name: "Sales", exact: true })).last().click();
  await page.getByRole("tab", { name: "By Channel" }).or(page.getByRole("button", { name: "By Channel" })).first().click();
  check("the report counts website, chat and Instagram apart", await until(async () => /Website/.test(await main.innerText()) && /Chat/.test(await main.innerText()) && /Instagram/.test(await main.innerText())));
  await shot("report");
  check("no page error and no 5xx along the way", wrong.length === 0, [...new Set(wrong)].join("; ").slice(0, 600));
} catch (e) {
  check("the journey finished", false, e);
  if (SHOTS) for (const [i, c] of browser.contexts().entries()) await c.pages()[0]?.screenshot({ path: join(SHOTS, `failed-${i}.png`), fullPage: true });
} finally {
  await bank({ everyone_pays: false }).catch(() => {});
  if (token) {
    await staff("settings/website/", { payments: { online: false, advance: "none" } }, "PATCH").catch(() => {});
    // back on the shelf what this run delivered, so the next finds the shop as it was
    const shop = (await staff("warehouses/?is_default=true").catch(() => ({ results: [] }))).results.find((/** @type {any} */ w) => w.is_default);
    if (shop && variant) await staff("inventory/adjust/", { warehouse_id: shop.id, variant_id: variant, quantity: "1", direction: "in", reason: "sandbox check" }).catch(() => {});
  }
  await browser.close();
  vite.kill();
}
process.exit(failed ? 1 : 0);
