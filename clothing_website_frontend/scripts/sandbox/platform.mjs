#!/usr/bin/env node
/**
 * The platform admin's own area, on the real backend, in a real browser: they
 * add a shop whose owner chooses a password from the email, pause it, go into a
 * shop and out again without mixing two shops up, and switch a courier on.
 * Needs `npm run sandbox`. Starts the admin app itself.
 *   node scripts/sandbox/platform.mjs [folder for screenshots]
 */

import { chromium } from "@playwright/test";
import AxeBuilder from "@axe-core/playwright";
import { spawn } from "node:child_process";
import { mkdirSync, readdirSync, readFileSync } from "node:fs";
import { join, resolve } from "node:path";
import { parseEnv } from "node:util";

/**
 * A page in the admin app's menu. Its group may be closed.
 * @param {import("@playwright/test").Page} page
 * @param {string} group
 * @param {string} name
 */
async function openMenu(page, group, name) {
  const menu = page.getByRole("navigation");
  // A count may follow the name: "Website orders 1 waiting for a call".
  const head = menu.getByRole("button", { name: new RegExp(`^${group}`) });
  if ((await head.getAttribute("aria-expanded")) !== "true") await head.click();
  await menu.getByRole("link", { name: new RegExp(`^${name}( \\d|$)`) }).click();
}

const DIR = resolve(import.meta.dirname, "../../.sandbox");
const ADMIN = resolve(import.meta.dirname, "../../../clothing/clothing_admin_frontend");
const APP = "http://localhost:5176";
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

// the same host name as the app, or the browser keeps the login cookie back
const vite = spawn(process.execPath, [join(ADMIN, "node_modules/vite/bin/vite.js"), "--port", "5176", "--strictPort"], {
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
  const login = async (/** @type {string} */ email, password = PASSWORD) => {
    await page.goto(`${APP}/login`);
    await page.context().clearCookies();
    await page.evaluate(() => localStorage.clear());
    await page.goto(`${APP}/login`);
    await page.getByLabel("Email").fill(email);
    await page.locator("input[type=password]").fill(password);
    await page.locator("button[type=submit]").click();
    await page.waitForURL(/\/(app|platform)(\/|$)/);
    await page.getByRole("heading").first().waitFor();
  };

  await login("platform@sandbox.test");
  check("the platform admin lands in the platform's own area", page.url().endsWith("/platform") && (await page.getByRole("link", { name: "Products" }).count()) === 0);
  await page.getByText("Needs doing").waitFor();
  await shot("platform-overview");
  await accessible("the platform's overview");
  const toShops = () => page.getByRole("navigation").getByRole("link", { name: "Shops", exact: true }).first().click();
  await toShops();
  const shop = (/** @type {string} */ name) => page.getByRole("row").filter({ hasText: name });
  await shop("Closet Nepal").waitFor();
  check("the platform admin sees every shop and its website", (await shop("Closet Nepal").innerText()).includes("closet-nepal.test") && (await shop("Empty Shop").innerText()).includes("None yet"));
  await shot("shops");
  await accessible("the shops page");

  // a new shop, its owner's first sign-in, and a pause
  const run = Date.now();
  const rita = `rita-${run}@himal.test`;
  await page.getByRole("button", { name: "Add a shop" }).click();
  await page.getByLabel(/^Name/).fill(`Himal ${run}`);
  await page.getByLabel("City").fill("Pokhara");
  await page.getByLabel(/^Email/).fill(rita);
  await page.getByLabel("First name").fill("Rita");
  await accessible("the new shop form");
  await page.getByRole("button", { name: "Add the shop" }).click();
  await page.getByText("Has not chosen a password yet").waitFor();
  check("a shop is added, and its owner emailed", await page.getByText(`We emailed ${rita}.`).isVisible());
  await shot("shop-new");
  await accessible("the shop's page");
  const its = page.url();
  let path = "";
  await until(async () => {
    for (const f of readdirSync(join(DIR, "mail"))) {
      const text = readFileSync(join(DIR, "mail", f), "utf8").replaceAll(/=\r?\n/g, "").replaceAll("=3D", "=");
      if (text.includes(`To: ${rita}`)) path = /\/reset-password\?\S+/.exec(text)?.[0] ?? "";
    }
    return path;
  });
  await page.goto(`${APP}${path}`);
  await page.getByLabel("Password").fill("Pashmina-77-x");
  await shot("choose-password").catch(() => {});
  await page.getByRole("button", { name: "Save it" }).click();
  await page.waitForURL("**/login");
  await login(rita, "Pashmina-77-x");
  await page.getByRole("navigation").first().waitFor();
  check("the owner chooses a password and lands in their own new shop", page.url().endsWith("/app/dashboard") && (await page.getByRole("navigation").first().locator("..").innerText()).includes(`Himal ${run}`));
  await openMenu(page, "Catalog", "Categories");
  check("which has the clothing categories already", await until(async () => /wear/i.test(await main.innerText())));

  await login("platform@sandbox.test");
  await page.goto(its);
  await page.getByRole("button", { name: "Pause", exact: true }).click();
  await page.getByLabel("Why").fill("Asked for a break");
  await page.getByRole("button", { name: "Pause the shop" }).click();
  await page.getByText("Nobody can work in this shop").waitFor();
  check("a pause is written down with its reason", await page.getByText("Asked for a break").first().isVisible().catch(() => false) || (await until(async () => page.getByText("Asked for a break").first().isVisible())));
  await login(rita, "Pashmina-77-x");
  check("the owner of a paused shop is told so", await until(async () => page.getByText(`Himal ${run} is paused`).isVisible()));
  if (SHOTS) await page.screenshot({ path: join(SHOTS, "paused.png") });
  await accessible("the paused page");
  await page.getByRole("button", { name: "Sign out" }).click();
  await page.waitForURL("**/login");
  await login("platform@sandbox.test");
  await page.goto(its);
  await page.getByRole("button", { name: "Open it again" }).click();
  await page.getByText("Nobody can work in this shop").waitFor({ state: "hidden" });

  const ncm = page.getByRole("switch", { name: /Nepal Can Move/ });
  await ncm.click();
  check("the platform admin switches Nepal Can Move on", await until(async () => (await ncm.getAttribute("aria-checked")) === "true"));

  const open = async (/** @type {string} */ name) => {
    await page.goto(`${APP}/platform/shops`);
    await page.getByRole("button", { name: `Open ${name}` }).click();
    await openMenu(page, "Online store", "Website");
    await page.getByRole("tab", { name: "Contact and returns" }).click();
    await page.getByLabel("WhatsApp number").waitFor();
  };
  await open("Closet Nepal");
  const number = await page.getByLabel("WhatsApp number").inputValue();
  const bar = page.getByRole("region", { name: "Platform admin" });
  check("a bar says whose shop this is", (await bar.innerText()).includes("You are inside Closet Nepal"));
  await shot("inside");
  await bar.getByRole("button", { name: "Leave the shop" }).click();
  await page.waitForURL("**/platform/shops/*");
  check("the visit was written down", await until(async () => /opened the shop/i.test(await main.innerText())));
  const collects = page.getByLabel("Where Pick & Drop collects");
  await until(async () => (await collects.locator("option").count()) > 2);
  check("and picks this shop's pickup address from the courier's own list", (await collects.locator("option").allInnerTexts()).includes("Jhamsikhel") && (await collects.inputValue()) === "Closet Nepal, Jhamsikhel Road");
  await shot("shop");
  await accessible("a shop's page with couriers");
  await page.goto(`${APP}/app/dashboard`);
  await page.waitForURL("**/platform/shops");
  check("after leaving, no shop is open", true);
  await open("Empty Shop");
  check("opening another shop never shows the last one's settings", number !== "" && (await page.getByLabel("WhatsApp number").inputValue()) === "");
  check("a new shop is told what is missing", await page.getByText("Before shoppers can order").isVisible());
  await shot("website-new-shop");
  await page.reload();
  await page.getByLabel("WhatsApp number").waitFor();
  check("a reload stays in the shop that was open", (await page.getByLabel("WhatsApp number").inputValue()) === "");

  await openMenu(page, "Online store", "Stores");
  await page.getByRole("button", { name: "Connect a store" }).click();
  await page.getByLabel("Store name").fill("Empty Shop");
  await page.getByLabel("Domain").fill("https://www.empty-shop.test/home");
  await page.getByRole("button", { name: "Connect", exact: true }).click();
  await page.getByText("empty-shop.test", { exact: true }).waitFor();
  await page.getByRole("button", { name: "API keys" }).click();
  await page.getByRole("button", { name: "New key" }).click();
  const entry = JSON.parse(await page.getByRole("dialog").locator("code").innerText());
  const [[domain, access]] = /** @type {[string, { key: string, tenant: string }][]} */ (Object.entries(entry));
  const world = await fetch(`${erp.DJANGO_API_BASE_URL}/storefront/world/`, { headers: { Authorization: `StoreKey ${access.key}`, "X-Store-Domain": domain } });
  check("a new website's key works as shown, ready to paste", domain === "empty-shop.test" && !!access.tenant && world.status !== 401 && world.status < 500, `${domain}, ${world.status}`);
  await page.keyboard.press("Escape");
  await page.getByRole("dialog").waitFor({ state: "hidden" });
  await page.getByRole("listitem").filter({ hasText: "empty-shop.test" }).locator("button").last().click();
  await page.getByRole("button", { name: "Disconnect", exact: true }).click();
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
