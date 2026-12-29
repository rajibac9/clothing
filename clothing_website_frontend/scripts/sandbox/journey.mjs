#!/usr/bin/env node
/**
 * One shopper's day on the real backend, in a real browser: look, choose, bag,
 * order; the shop sells one meanwhile; the owner changes a price; the ERP goes
 * down and comes back. For the read-only `erp` driver, where orders go to
 * WhatsApp (checkout.mjs is for `storefront`). Needs `npm run sandbox`, and the
 * site built and started with that driver's settings:
 *   node --env-file=.sandbox/erp.env scripts/sandbox/site.mjs build   (then start)
 *   node scripts/sandbox/journey.mjs            everything but the outage
 *   node scripts/sandbox/journey.mjs --down     only what must hold while the ERP is down
 */

import { chromium } from "@playwright/test";
import { createHmac } from "node:crypto";
import { readFileSync } from "node:fs";
import { join, resolve } from "node:path";

const DIR = resolve(import.meta.dirname, "../../.sandbox");
const env = Object.fromEntries(readFileSync(join(DIR, "erp.env"), "utf8").split("\n").filter(Boolean).map((l) => [l.slice(0, l.indexOf("=")), l.slice(l.indexOf("=") + 1)]));
const SITE = "http://localhost:3044";
let failed = 0;
const check = (/** @type {string} */ what, /** @type {unknown} */ ok, /** @type {unknown} */ detail = "") => {
  if (!ok) failed++;
  console.log(`${ok ? "✓" : "✗"} ${what}${detail === "" ? "" : `  (${detail})`}`);
};

const browser = await chromium.launch({ channel: "chrome" });
const open = async (js = true) => {
  const c = await browser.newContext({ viewport: { width: 390, height: 780 }, javaScriptEnabled: js, isMobile: true, hasTouch: true });
  const page = await c.newPage();
  /** @type {string[]} */
  const wrong = [];
  page.on("pageerror", (e) => wrong.push(String(e)));
  page.on("response", (r) => r.status() >= 500 && wrong.push(`${r.status()} ${new URL(r.url()).pathname}`));
  return { page, wrong };
};
const text = async (/** @type {import("@playwright/test").Page} */ p) => p.locator("main").innerText();

if (process.argv.includes("--down")) {
  const { page } = await open();
  for (const path of ["/", "/piece/satin-bomber", "/collection/mens-wear", "/visit"]) {
    const r = await page.goto(SITE + path);
    check(`${path} still opens`, r?.status() === 200 && (await text(page)).length > 200, r?.status());
  }
  check("stock says it can't answer", (await fetch(`${SITE}/api/storefront/stock?piece=satin-bomber`)).status === 503);
  await page.goto(SITE + "/");
  await page.evaluate(async (slug) => {
    const html = await (await fetch(`/piece/${slug}`)).text();
    const v = /data-variant="([^"]+)"/.exec(html)?.[1];
    localStorage.setItem("fs:bag:v1", JSON.stringify([{ piece: slug, variant: v, quantity: 1 }]));
  }, "satin-bomber");
  await page.goto(`${SITE}/bag`);
  await page.getByRole("button", { name: "Try again" }).waitFor({ timeout: 40_000 });
  check("the bag is kept, with a way to try again", (await text(page)).includes("Your bag is safe"));
} else {
  const token = (await staff("auth/login/", { email: "owner@closet-nepal.test", password: JSON.parse(readFileSync(join(DIR, "secrets.json"), "utf8")).owner })).access;
  /** @param {string} path @param {unknown} [body] @param {string} [method] @returns {Promise<any>} */
  async function staff(path, body, method = body ? "POST" : "GET") {
    const r = await fetch(`${env.DJANGO_API_BASE_URL}/${path}`, {
      method,
      headers: { "Content-Type": "application/json", "X-Tenant-ID": env.ERP_TENANT_ID, ...(path.startsWith("auth") ? {} : { Authorization: `Bearer ${token}` }) },
      body: body ? JSON.stringify(body) : undefined,
    });
    const j = await r.json();
    if (!r.ok) throw new Error(`${path} ${r.status} ${JSON.stringify(j)}`);
    return j.data ?? j;
  }

  const { page, wrong } = await open();
  await page.goto(SITE);
  await page.locator("[data-cloth]").first().waitFor({ timeout: 15_000 }).catch(() => {});
  check("home hangs real cloth made from the ERP's uploads", (await page.locator("[data-cloth]").count()) > 0);
  check("every photo loaded", (await page.locator("main img").evaluateAll((all) => all.filter((i) => /** @type {any} */ (i).complete && !(/** @type {any} */ (i).naturalWidth)).length)) === 0);

  await page.goto(`${SITE}/piece/rani-pink`);
  const sizes = await page.locator("[data-variant]").evaluateAll((all) => all.map((i) => /** @type {HTMLElement} */ (i).dataset.size));
  check("sizes read smallest first", sizes.join() === "S,M,XL", sizes.join());
  await page.locator("label:has(input[data-size='M'])").click();
  const add = page.getByRole("button", { name: "Add to Bag" });
  for (let i = 0; i < 5; i++) await add.click();
  await add.click();
  check("the bag stops at what the shop has", /5 is the most/i.test(await page.locator("[data-stock-note]").innerText()), await page.locator("[data-stock-note]").innerText());

  await page.goto(`${SITE}/bag`);
  await page.getByText("NPR 17,252.50").first().waitFor({ timeout: 10_000 });
  check("five at 3,450.50 is 17,252.50, added up by the server", true);

  const piece = (await staff("products/?search=Rani")).results[0];
  const variant = (await staff(`products/${piece.id}/variants/`)).results.find((/** @type {any} */ v) => v.sku === "RANI-M");
  const shop = (await staff("warehouses/")).results.find((/** @type {any} */ w) => w.is_default);
  const move = (/** @type {string} */ direction) => staff("inventory/adjust/", { warehouse_id: shop.id, variant_id: variant.id, quantity: "3", direction, reason: "sandbox journey" });
  await move("out");
  try {
    await page.reload();
    await page.getByText("Only 2 left").waitFor({ timeout: 10_000 });
    check("three sell in the shop: the bag drops to two and says why", (await text(page)).includes("NPR 6,901"));
    const less = page.getByRole("button", { name: "One less" });
    await less.click();
    check("the button keeps the focus while it is priced again", await less.evaluate((b) => document.activeElement === b));
    await page.getByText("NPR 3,450.50").first().waitFor();
    const href = new URL((await page.getByRole("link", { name: "Send the bag on WhatsApp" }).getAttribute("href")) ?? "");
    check("the WhatsApp message names the size, not its code", /size M · NPR 3,450\.50/.test(href.searchParams.get("text") ?? ""));

    // what staff do with it: a sales order from nothing but the message
    await page.locator("input[name='zone']").first().check();
    await page.locator("[aria-busy='false'] strong").waitFor();
    const total = (await page.locator("strong").innerText()).replace(/[^\d.]/g, "");
    const message = new URL((await page.getByRole("link", { name: "Send the bag on WhatsApp" }).getAttribute("href")) ?? "").searchParams.get("text") ?? "";
    const read = (/** @type {RegExp} */ re) => re.exec(message)?.[1] ?? "";
    const [code, fee, reference] = [read(/Code (\S+)/), read(/Deliver to: .*?NPR ([\d,.]+)/).replaceAll(",", ""), read(/Order reference: (\S+)/)];
    const named = (await staff(`products/${piece.id}/variants/`)).results.find((/** @type {any} */ v) => v.sku === code);
    const order = await staff("sales-orders/", {
      warehouse_id: shop.id, currency: "NPR", customer_reference: reference, shipping_amount: fee,
      lines: [{ variant_id: named?.id, quantity: "1" }],
    });
    const filed = (await staff(`sales-orders/?search=${reference}`)).results;
    check("the message is enough to file a sales order, found again by its reference", filed.length === 1 && filed[0].id === order.id, `${reference} → ${order.order_number}`);
    check("the ERP's total is the one the shopper saw", Number(filed[0]?.total_amount) === Number(total), `${filed[0]?.total_amount} = ${total}`);
  } finally {
    await move("in");
  }

  const signal = async (/** @type {string} */ secret) => {
    const body = JSON.stringify({ tags: ["piece:rani-pink", "collections"] });
    const ts = String(Math.floor(Date.now() / 1000));
    return (await fetch(`${SITE}/api/revalidate`, { method: "POST", body, headers: { "X-Timestamp": ts, "X-Signature": `sha256=${createHmac("sha256", secret).update(`${ts}.${body}`).digest("hex")}` } })).status;
  };
  const price = async () => /NPR \d+(?:,\d+)*(?:\.\d+)?/.exec(await (await fetch(`${SITE}/piece/rani-pink`)).text())?.[0];
  check("an unsigned refresh is refused", (await signal("wrong-secret-wrong-secret")) === 401);
  await staff(`products/${piece.id}/`, { selling_price: "2999.00" }, "PATCH");
  try {
    const t = Date.now();
    check("a signed refresh is accepted", (await signal(env.REVALIDATE_SECRET)) === 200);
    let now = await price();
    while (now !== "NPR 2,999" && Date.now() - t < 15_000) now = await price();
    check("the new price is on the page", now === "NPR 2,999", `${now}, ${Date.now() - t} ms after the signal`);
  } finally {
    await staff(`products/${piece.id}/`, { selling_price: "3450.50" }, "PATCH");
    await signal(env.REVALIDATE_SECRET);
  }

  const nojs = await open(false);
  for (const [path, words, status] of /** @type {const} */ ([["/", "Satin bomber", 200], ["/nowhere", "isn’t here", 404], ["/piece/sizeless-tee", "isn’t on the rail", 0], ["/collection/nothing", "isn’t on the rail", 0]])) {
    const r = await nojs.page.goto(SITE + path);
    check(`without JavaScript, ${path} is a real page`, (await text(nojs.page)).includes(words) && (!status || r?.status() === status), r?.status());
  }
  for (const path of ["/robots.txt", "/sitemap.xml", "/icon.svg"]) check(`${path} answers`, (await fetch(SITE + path)).status === 200);
  check("no page error and no 5xx along the way", wrong.length === 0, wrong.join("; "));
}
await browser.close();
process.exit(failed ? 1 : 0);
