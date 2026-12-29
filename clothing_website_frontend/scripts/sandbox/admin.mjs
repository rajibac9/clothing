#!/usr/bin/env node
/**
 * The admin app's website screens, on the real backend, in a real browser:
 * staff confirm an order, the owner changes the website and sees it change,
 * and a platform admin moves between shops without mixing them up.
 * Needs `npm run sandbox`, and `npm run build:sandbox && npm run start:sandbox`.
 * Starts the admin app itself.
 *   node scripts/sandbox/admin.mjs [folder for screenshots]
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
const APP = "http://localhost:5174";
const SITE = "http://localhost:3044";
const SHOTS = process.argv[2];
if (SHOTS) mkdirSync(SHOTS, { recursive: true });
const erp = /** @type {Record<string, string>} */ (parseEnv(readFileSync(join(DIR, "erp.env"), "utf8")));
const { owner: PASSWORD } = JSON.parse(readFileSync(join(DIR, "secrets.json"), "utf8"));
let failed = 0;
const check = (/** @type {string} */ what, /** @type {unknown} */ ok, /** @type {unknown} */ detail = "") => {
  if (!ok) failed++;
  console.log(`${ok ? "✓" : "✗"} ${what}${detail === "" ? "" : `  (${detail})`}`);
};
/** @param {() => Promise<unknown>} fn @param {number} [ms] */
async function until(fn, ms = 30_000) {
  for (const end = Date.now() + ms; Date.now() < end; await new Promise((go) => setTimeout(go, 300))) if (await fn().catch(() => false)) return true;
  return false;
}

let variant = /** @type {string | undefined} */ (undefined);

/** Puts back the piece this run delivered, so the next check finds the shop as it was. */
async function restock() {
  const call = async (/** @type {string} */ path, /** @type {any} */ body = undefined, token = "") => {
    const r = await fetch(`${erp.DJANGO_API_BASE_URL}/${path}`, {
      method: body ? "POST" : "GET", body: body && JSON.stringify(body),
      headers: { "Content-Type": "application/json", "X-Tenant-ID": erp.ERP_TENANT_ID, ...(token && { Authorization: `Bearer ${token}` }) },
    });
    if (!r.ok) throw new Error(`${path} ${r.status} ${await r.text()}`);
    const j = await r.json();
    return j.data ?? j;
  };
  const { access } = await call("auth/login/", { email: "owner@kalo-dhaago.test", password: PASSWORD });
  const shop = (await call("warehouses/?is_default=true", undefined, access)).results.find((/** @type {any} */ w) => w.is_default);
  await call("inventory/adjust/", { warehouse_id: shop.id, variant_id: variant, quantity: "1", direction: "in", reason: "sandbox check" }, access);
}

/** An order the way the site's own page places one. */
async function order(advance = false) {
  const email = `admin-${Date.now()}@example.test`;
  const post = async (/** @type {string} */ step, /** @type {any} */ body) => {
    const r = await fetch(`${SITE}/api/checkout/${step}`, { method: "POST", body: JSON.stringify(body) });
    const j = await r.json();
    if (!r.ok) throw new Error(`${step} ${r.status} ${JSON.stringify(j)}`);
    return j;
  };
  const { pieces } = await (await fetch(`${SITE}/api/storefront/stock?piece=rani-pink`)).json();
  // a size that is left (none: npm run sandbox -- --fresh)
  variant = Object.entries(pieces["rani-pink"].variants).find(([, v]) => /** @type {any} */ (v).available > 0)?.[0];
  await post("email", { email });
  let code = "";
  await until(async () => {
    for (const f of readdirSync(join(DIR, "mail"))) {
      const text = readFileSync(join(DIR, "mail", f), "utf8");
      if (text.includes(`To: ${email}`)) code = /is (\d{6})/.exec(text)?.[1] ?? "";
    }
    return code;
  });
  const { emailProof } = await post("verify", { email, code });
  // one of the courier's areas, with what delivery there costs
  const districts = await (await fetch(`${SITE}/api/checkout/areas`)).json();
  const wanted = advance ? "TORIPANI" : "PATAN DHOKA";
  const [branch, area] = districts.flatMap((/** @type {any} */ d) => d.branches).flatMap((/** @type {any} */ b) => b.areas.map((/** @type {any} */ a) => [b, a[0]])).find((/** @type {any} */ [, a]) => a.toUpperCase() === wanted);
  await post("place", {
    key: crypto.randomUUID(), emailProof, name: "Sita Example", phone: "9812345678", payment: advance ? "advance" : "cod", total: (3450.5 + Number(branch.fee)).toFixed(2),
    address: { branch: branch.name, area, municipality: "Lalitpur", ward: 3, tole: "House 4", landmark: "Patan Dhoka gate", pin: advance ? null : [27.678901, 85.321002] },
    lines: [{ variant, quantity: 1 }], note: "Call after five",
  });
  return email;
}

// the same host name as the app, or the browser keeps the login cookie back
const vite = spawn(process.execPath, [join(ADMIN, "node_modules/vite/bin/vite.js"), "--port", "5174", "--strictPort"], {
  cwd: ADMIN, stdio: "ignore", env: { ...process.env, VITE_API_BASE_URL: erp.DJANGO_API_BASE_URL.replace("127.0.0.1", "localhost") },
});
const browser = await chromium.launch({ channel: "chrome" });
try {
  if (!(await until(async () => (await fetch(APP)).ok))) throw new Error("the admin app did not start");
  const page = await (await browser.newContext({ viewport: { width: 1360, height: 900 } })).newPage();
  page.setDefaultTimeout(15_000);
  /** @type {string[]} */
  const wrong = [];
  page.on("pageerror", (e) => wrong.push(String(e)));
  page.on("console", (m) => m.type() === "error" && !/status of 4\d\d/.test(m.text()) && wrong.push(m.text()));
  page.on("response", (r) => r.status() >= 500 && wrong.push(`${r.status()} ${r.url()}`));
  const main = page.locator("main");
  const shot = async (/** @type {string} */ name) => {
    if (!SHOTS) return;
    // the app scrolls inside <main>: show all of it
    const height = await main.evaluate((m) => m.scrollHeight + 80);
    await page.setViewportSize({ width: 1360, height: Math.max(900, height) });
    await page.screenshot({ path: join(SHOTS, `${name}.png`) });
    await page.setViewportSize({ width: 1360, height: 900 });
  };
  const accessible = async (/** @type {string} */ what, inside = "main") => {
    const { violations } = await new AxeBuilder({ page }).include(inside).analyze();
    check(`${what} is accessible`, violations.length === 0, violations.map((v) => `${v.id}: ${v.nodes.map((n) => n.target).slice(0, 3)}`).join("; "));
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
  const site = async () => (await fetch(SITE)).text();

  /** Two orders sent with the sandbox's own courier: one arrives, one gets no answer. */
  async function parcels() {
    const courier = (/** @type {object} */ body) => fetch("http://127.0.0.1:8045/set", { method: "POST", headers: { Authorization: "token key:secret" }, body: JSON.stringify(body) });
    const dialog = page.getByRole("dialog");
    const parcel = dialog.getByRole("region", { name: "Parcel" });
    const book = dialog.getByRole("button", { name: "Book with Pick & Drop" });
    const start = async (advance = false) => {
      const email = await order(advance);
      await page.goto(`${APP}/app/ecommerce/orders`);
      const row = page.getByRole("row").filter({ hasText: "Sita Example" });
      await page.getByPlaceholder(/Name, phone/).fill(email);
      await until(async () => (await row.count()) === 1);
      await row.click();
      await dialog.getByRole("button", { name: "I called, confirm it" }).click();
      if (!advance) await until(async () => book.isEnabled());
      return email;
    };
    const email = await start();
    check("the branch that covers the address is already chosen", (await dialog.getByLabel(/Pick & Drop branch/).inputValue()) === "PATAN");
    check("the rider's note opens the shopper's pin on a map", (await dialog.getByLabel("Note for the rider").inputValue()) === "Map: https://www.google.com/maps?q=27.678901,85.321002", await dialog.getByLabel("Note for the rider").inputValue());
    check("the cash to collect is the order's total", /collects\s+Rs\s3,550\.50/.test(await dialog.innerText()), /The rider collects[^\n]*/.exec(await dialog.innerText())?.[0]);
    await shot("send");
    await accessible("the parcel form", "[role=dialog]");
    await book.dblclick();
    await parcel.getByText("Booked", { exact: true }).waitFor();
    check("one press books it, with their number and link", /PND-\d+/.test(await parcel.innerText()) && ((await parcel.getByRole("link").getAttribute("href")) ?? "").startsWith("https://pickndropnepal.com/track/"));
    check("an order a courier has can't be cancelled first", await until(async () => dialog.getByRole("button", { name: "Cancel order" }).isDisabled()));
    await shot("parcel");
    await accessible("the parcel", "[role=dialog]");
    await parcel.getByRole("button", { name: "The rider has it" }).click();
    await parcel.getByText("On the way", { exact: true }).waitFor();
    let link = "";
    await until(async () => {
      for (const f of readdirSync(join(DIR, "mail"))) {
        const text = readFileSync(join(DIR, "mail", f), "utf8").replaceAll("=\n", "");
        if (text.includes(`To: ${email}`) && text.includes("is on its way") && text.includes("/track/PND-")) link = /\/order\/[0-9a-f-]{36}/.exec(text)?.[0] ?? "";
      }
      return link;
    });
    check("the shopper is emailed the tracking link", link);
    const theirs = async () => (await fetch(`${SITE}${link}`)).text();
    check("their page links to it, without a phone or address", /Follow it with(?: |<!-- -->)*Pick &amp; Drop/.test(await theirs()) && !/98123|Patan Dhoka|Sita/.test(await theirs()));
    const shopper = await (await browser.newContext({ viewport: { width: 390, height: 780 } })).newPage();
    await shopper.goto(`${SITE}${link}`);
    await shopper.getByRole("heading", { name: "Your order is on its way" }).waitFor();
    if (SHOTS) await shopper.screenshot({ path: join(SHOTS, "shopper-parcel.png") });
    const { violations } = await new AxeBuilder({ page: shopper }).analyze();
    check("the shopper's page is accessible", violations.length === 0, violations.map((v) => `${v.id}: ${v.nodes[0].target}`).join("; "));
    const number = /PND-\d+/.exec(await parcel.innerText())?.[0] ?? "";
    await courier({ orders: { [number]: "Delivered" } });
    await parcel.getByRole("button", { name: "Ask where it is" }).click();
    await parcel.getByText("Delivered", { exact: true }).waitFor();
    check("delivered, there and on the shopper's page", (await theirs()).includes("Your order was delivered"));
    await restock();
    await shopper.context().close();
    await dialog.getByRole("link", { name: "Open the sales order" }).click();
    await page.getByRole("tab", { name: "Delivery", exact: true }).click();
    const same = main.getByRole("region", { name: "Parcel" });
    await same.getByText("Delivered", { exact: true }).waitFor();
    check("the sales order shows the same parcel, and its stock has gone out", (await same.innerText()).includes(number) && (await main.innerText()).includes("Fulfilled"));
    await shot("sales-order");

    await start();
    await courier({ answer: "lost" });
    await book.click();
    await parcel.getByText("Needs a check").waitFor();
    await courier({});
    await parcel.getByRole("button", { name: "Look for it there" }).click();
    await parcel.getByText("Booked", { exact: true }).waitFor();
    check("a parcel whose answer was lost is found there by our reference", /PND-\d+/.test(await parcel.innerText()));
    await parcel.getByRole("button", { name: "Cancel the parcel" }).click();
    await parcel.getByRole("button", { name: "Yes, cancel the parcel" }).click();
    check("cancelling it cancels it with the courier, and it can be sent again", await until(async () => book.isEnabled()));

    await courier({ answer: "silence" });
    await book.click();
    await parcel.getByText("Needs a check").waitFor();
    await courier({});
    check("no answer: it asks staff to look, and offers no second try", (await book.count()) === 0);
    await shot("unsure");
    await accessible("the unsure parcel", "[role=dialog]");
    await parcel.getByRole("button", { name: "It is not there" }).click();
    await parcel.getByRole("button", { name: "Yes, I looked: not there" }).click();
    await until(async () => book.isEnabled());
    await book.click();
    await parcel.getByText("Booked", { exact: true }).waitFor();
    check("after looking, it can be sent again", true);
    await parcel.getByRole("button", { name: "Cancel the parcel" }).click();
    await parcel.getByRole("button", { name: "Yes, cancel the parcel" }).click();
    await until(async () => dialog.getByRole("button", { name: "Cancel order" }).isEnabled());
    await dialog.getByRole("button", { name: "Cancel order" }).click();
    await page.getByRole("button", { name: "Cancel the order" }).click();
    await dialog.getByText("Cancelled", { exact: true }).first().waitFor();

    const prepaid = await start(true);
    await dialog.getByText("This shopper pays before it is sent.", { exact: false }).waitFor();
    check("paid before delivery: it can't be sent until the payment is recorded", (await book.count()) === 0 && (await dialog.innerText()).includes("To be paid before you send it"));
    await shot("advance");
    await dialog.getByRole("link", { name: "Open the sales order" }).click();
    await page.getByRole("tab", { name: /Bills & Receipts/ }).waitFor();
    await page.getByRole("button", { name: "Record Payment" }).click();
    await page.waitForURL("**/app/payments/*");
    await page.getByRole("button", { name: "Record Payment" }).click();
    await dialog.getByLabel(/Payment Method/).selectOption({ label: "Cash" });
    await dialog.getByRole("button", { name: "Confirm Payment" }).click();
    await dialog.waitFor({ state: "hidden" });
    await page.goto(`${APP}/app/ecommerce/orders`);
    await page.getByPlaceholder(/Name, phone/).fill(prepaid);
    // the list opens on the orders waiting for a call: this one waits to be sent
    await page.getByRole("tab", { name: /^To send/ }).click();
    await page.getByPlaceholder(/Name, phone/).fill(prepaid);
    const paidRow = page.getByRole("row").filter({ hasText: "Sita Example" });
    await until(async () => (await paidRow.count()) === 1);
    await paidRow.click();
    await until(async () => book.isEnabled());
    const paid = await dialog.innerText();
    check("once it is, it can be, and the rider collects nothing", paid.includes("Total, paid") && !/collects\s+Rs\s[1-9]/.test(paid) && (await book.isEnabled()), /[^\n]*collect[^\n]*/i.exec(paid)?.[0]);
    await shot("advance-paid");
    await dialog.getByRole("button", { name: "Cancel order" }).click();
    await page.getByRole("button", { name: "Cancel the order" }).click();
    await dialog.getByText("Cancelled", { exact: true }).first().waitFor();
    check("cancelled after paying: the email says the shop returns it", await until(async () =>
      readdirSync(join(DIR, "mail")).some((f) => {
        const text = readFileSync(join(DIR, "mail", f), "utf8").replaceAll("=\n", "");
        return text.includes(`To: ${prepaid}`) && text.includes("The shop returns what you paid.");
      }), 10_000));

    await page.goto(`${APP}/app/ecommerce/couriers`);
    await page.getByRole("heading", { name: "Pick & Drop" }).waitFor();
    check("an owner can't switch a courier on", (await page.getByRole("switch").count()) === 0 && (await page.getByText(/Ask the platform admin to switch Nepal Can Move on/).isVisible()));
    await shot("couriers");
    await accessible("the couriers page");
    await page.getByRole("button", { name: "Ask for a pickup" }).click();
    await page.getByRole("button", { name: "Ask them to come" }).click();
    await page.getByText(/Pickup asked for\.|within the last hour/).waitFor(); // the second when this ran already
    check("a pickup is asked for, once an hour at most", true);
  }

  const email = await order();
  await login("owner@kalo-dhaago.test");
  check("an owner is not shown other shops", (await page.getByRole("link", { name: "All Shops" }).count()) === 0);

  await openMenu(page, "Sell", "Website Orders");
  await page.waitForURL("**/ecommerce/orders");
  await page.getByPlaceholder(/Name, phone/).fill(email);
  const row = page.getByRole("row").filter({ hasText: "Sita Example" });
  await until(async () => (await row.count()) === 1);
  check("the new order is waiting for a call", (await row.innerText()).includes("Call to confirm"));
  await shot("orders");
  await accessible("the orders page");
  await row.click();
  const dialog = page.getByRole("dialog");
  await dialog.getByText("Patan Dhoka gate").waitFor();
  check("it can be phoned and messaged", (await dialog.getByRole("link", { name: "9812345678" }).getAttribute("href")) === "tel:+9779812345678" && (await dialog.getByRole("link", { name: "WhatsApp" }).getAttribute("href")) === "https://wa.me/9779812345678");
  check("staff can open the pinned door on a map", ((await dialog.getByRole("link", { name: "Their door on the map" }).getAttribute("href")) ?? "").endsWith("?q=27.678901,85.321002"));
  await shot("order");
  await dialog.getByRole("button", { name: "I called, confirm it" }).click();
  await dialog.getByText("Confirmed", { exact: true }).waitFor();
  check("confirming it says so", true);
  await dialog.getByRole("button", { name: "Cancel order" }).click();
  await page.getByRole("button", { name: "Cancel the order" }).click();
  await dialog.getByText("Cancelled", { exact: true }).waitFor();
  check("and it can still be cancelled", (await dialog.getByRole("button", { name: /confirm|cancel/i }).count()) === 0);

  await parcels();

  await page.goto(`${APP}/app/ecommerce/website`);
  await page.getByRole("heading", { name: "Look" }).waitFor();
  const save = page.getByRole("button", { name: "Save changes" });
  check("nothing to save until something changes", await save.isDisabled());
  await shot("website");
  await accessible("the website page");
  const valley = page.getByRole("group", { name: "Kathmandu Valley" });
  check("each delivery area says which districts it is", (await valley.getByRole("button", { name: /^Remove (Kathmandu|Lalitpur|Bhaktapur)$/ }).count()) === 3 && (await main.getByText("All the others", { exact: true }).count()) === 1);
  await valley.getByLabel("Add a district").selectOption("Kavrepalanchok");
  await save.click();
  await page.getByText("Saved. The website updates").first().waitFor();
  const home = async (/** @type {string} */ name) => (await (await fetch(`${SITE}/api/checkout/areas`)).json()).find((/** @type {any} */ d) => d.name === name);
  check("a district the owner adds gets that area's cash on delivery at checkout", await until(async () => (await home("Kavrepalanchok")).cod === true));
  await valley.getByRole("button", { name: "Remove Kavrepalanchok" }).click();
  await save.click();
  await until(async () => save.isDisabled());
  const days = page.getByLabel("Days to return a piece");
  const was = await days.inputValue();
  await days.fill("23");
  await save.click();
  await page.getByText("Saved. The website updates").first().waitFor();
  check("a change reaches the website by itself", await until(async () => /within (<!-- -->)?23(<!-- -->)? days/.test(await site())));
  await days.fill(was);
  await save.click();
  await until(async () => save.isDisabled());
  await page.getByLabel("WhatsApp number").fill("12");
  await save.click();
  await page.getByText("Please fix these").waitFor();
  check("a wrong number is refused, in words", (await main.innerText()).includes("Whatsapp:"), (await page.getByRole("alert").filter({ hasText: "Please fix" }).innerText()).replaceAll("\n", " "));

  await page.goto(`${APP}/app/products`);
  await page.getByPlaceholder(/Search by style/).fill("Rani");
  await page.getByRole("row").filter({ hasText: "Rani" }).first().click();
  await page.getByRole("tab", { name: "Website", exact: true }).click();
  const shown = page.getByRole("switch", { name: "Show on the website" });
  check("the product says it is on the website", (await shown.getAttribute("aria-checked")) === "true");
  await shot("product");
  await accessible("the product's website tab", "main fieldset");
  const onSite = async () => /<h1[^>]*>Rani pink/.test(await (await fetch(`${SITE}/piece/rani-pink`)).text());
  await shown.click();
  await page.getByRole("button", { name: "Save", exact: true }).click();
  check("hiding it takes it off the website", await until(async () => !(await onSite())));
  await until(async () => (await shown.getAttribute("aria-checked")) === "false");
  await shown.click();
  await page.getByRole("button", { name: "Save", exact: true }).click();
  check("showing it puts it back", await until(onSite));

  await page.goto(`${APP}/app/products`);
  await page.getByPlaceholder(/Search by style/).fill("Boxy tee");
  await page.getByRole("row").filter({ hasText: "Boxy tee" }).first().click();
  await page.getByRole("button", { name: /^Photos/ }).click();
  const use = page.getByLabel(/is used for on the website/).first();
  const before = await use.inputValue();
  const saved = () => page.waitForResponse((r) => r.request().method() === "PATCH" && r.url().includes("/images/") && r.ok());
  await Promise.all([saved(), use.selectOption("detail")]);
  await page.reload();
  await page.getByRole("button", { name: /^Photos/ }).click();
  check("what a photo is for is kept", (await use.inputValue()) === "detail", `${before} → detail`);
  await Promise.all([saved(), use.selectOption(before)]);

  await login("platform@sandbox.test");
  await page.getByRole("link", { name: "All Shops" }).click();
  const shop = (/** @type {string} */ name) => page.getByRole("row").filter({ hasText: name });
  await shop("Kalo Dhaago").waitFor();
  check("the platform admin sees every shop and its website", (await shop("Kalo Dhaago").innerText()).includes("kalo-dhaago.test") && (await shop("Empty Shop").innerText()).includes("None yet"));
  await shot("shops");
  await accessible("the shops page");
  const open = async (/** @type {string} */ name) => {
    await page.getByRole("link", { name: "All Shops" }).click();
    const button = shop(name).getByRole("button");
    await button.waitFor();
    if ((await button.innerText()) === "Open") await button.click();
    await openMenu(page, "Online Store", "Website");
    await page.getByRole("heading", { name: "Look" }).waitFor();
  };
  await open("Kalo Dhaago");
  const number = await page.getByLabel("WhatsApp number").inputValue();
  await openMenu(page, "Delivery", "Couriers");
  const collects = page.getByLabel("Where the rider collects").first();
  await until(async () => (await collects.locator("option").count()) > 2);
  check("and picks this shop's pickup address from the courier's own list", (await collects.locator("option").allInnerTexts()).includes("Jhamsikhel") && (await collects.inputValue()) === "Kalo Dhaago, Jhamsikhel Road");
  await shot("couriers-platform");
  await accessible("the platform admin's couriers page");
  await page.getByRole("switch").last().click();
  const from = page.getByLabel(/branch your parcels start from/);
  await from.fill((await from.inputValue()) === "TINKUNE" ? "pokhara" : "tinkune");
  await until(async () => page.getByRole("button", { name: "Save" }).last().isEnabled());
  await page.getByRole("button", { name: "Save" }).last().click();
  check("the platform admin switches Nepal Can Move on", await until(async () => (await page.getByText("In use", { exact: true }).count()) === 2));
  await page.getByRole("switch").last().click(); // off again, so this can run twice
  await until(async () => (await page.getByText("In use", { exact: true }).count()) === 1);
  await open("Empty Shop");
  check("opening another shop never shows the last one's settings", number !== "" && (await page.getByLabel("WhatsApp number").inputValue()) === "");
  check("a new shop is told what is missing", await page.getByText("Before shoppers can order").isVisible());
  await shot("website-new-shop");
  await page.reload();
  await page.getByRole("heading", { name: "Look" }).waitFor();
  check("a reload stays in the shop that was open", (await page.getByLabel("WhatsApp number").inputValue()) === "");

  await openMenu(page, "Online Store", "Stores");
  await page.getByRole("button", { name: "Connect Store" }).click();
  await page.getByLabel("Store Name").fill("Empty Shop");
  await page.getByLabel("Domain").fill("https://www.empty-shop.test/home");
  await page.getByRole("button", { name: "Connect", exact: true }).click();
  await page.getByText("empty-shop.test", { exact: true }).waitFor();
  await page.getByRole("button", { name: "API Keys" }).click();
  await page.getByRole("button", { name: "Generate New Key" }).click();
  const entry = JSON.parse(await page.getByRole("dialog").locator("code").innerText());
  const [[domain, access]] = /** @type {[string, { key: string, tenant: string }][]} */ (Object.entries(entry));
  const world = await fetch(`${erp.DJANGO_API_BASE_URL}/storefront/world/`, { headers: { Authorization: `StoreKey ${access.key}`, "X-Store-Domain": domain } });
  check("a new website's key works as shown, ready to paste", domain === "empty-shop.test" && !!access.tenant && world.status !== 401 && world.status < 500, `${domain}, ${world.status}`);
  await page.keyboard.press("Escape");
  await page.getByRole("dialog").waitFor({ state: "hidden" });
  await page.getByRole("listitem").filter({ hasText: "empty-shop.test" }).locator("button").last().click();
  await page.getByRole("dialog").getByRole("button").last().click();
  await page.getByText("No stores connected").waitFor();

  check("no page error and no 5xx along the way", wrong.length === 0, [...new Set(wrong)].join("; ").slice(0, 600));
} catch (e) {
  check("the journey finished", false, e);
  const page = browser.contexts()[0]?.pages()[0];
  if (SHOTS && page) await page.screenshot({ path: join(SHOTS, "failed.png") });
} finally {
  await browser.close();
  vite.kill();
}
process.exit(failed ? 1 : 0);
