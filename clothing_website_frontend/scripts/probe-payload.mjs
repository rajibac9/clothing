/**
 * Gate G1a probe: nothing forbidden reaches the browser.
 *
 * Fetches, for one store and piece: the HTML, the RSC payload (`RSC: 1`),
 * the stock API and a bag summary, then fails if any forbidden key
 * (contracts.FORBIDDEN_DTO_KEYS) or any --deny value appears in them.
 *
 * Usage:
 *   node scripts/probe-payload.mjs <origin> <host> <piece-slug> [--deny=Balaju,900.0000]
 */

import { request } from "node:http";
import { FORBIDDEN_DTO_KEYS } from "../src/lib/contracts.js";
import { report } from "./lib/files.mjs";

const [origin, host, slug, ...rest] = process.argv.slice(2);
if (!origin || !host || !slug) {
  console.error("usage: probe-payload.mjs <origin> <host> <piece-slug> [--deny=a,b]");
  process.exit(2);
}
const deny = (rest.find((a) => a.startsWith("--deny="))?.slice(7) ?? "").split(",").filter(Boolean);

/**
 * node:http rather than fetch: fetch does not let callers set the Host header,
 * and the store is chosen by Host.
 * @param {string} path
 * @param {{ method?: string, headers?: Record<string, string>, body?: string, followed?: boolean }} [init]
 * @returns {Promise<{ status: number, body: string }>}
 */
function get(path, init = {}) {
  const url = new URL(path, origin);
  return new Promise((resolve, reject) => {
    const req = request(url, { method: init.method ?? "GET", headers: { ...init.headers, Host: host } }, (res) => {
      let body = "";
      res.setEncoding("utf8");
      res.on("data", (c) => (body += c));
      res.on("end", () => {
        // Follow one same-origin redirect (Next 16 rewrites RSC requests to the right `_rsc` value).
        const location = res.headers.location;
        if (res.statusCode && [307, 308].includes(res.statusCode) && location && !init.followed && location.startsWith("/")) {
          resolve(get(location, { ...init, followed: true }));
        } else resolve({ status: res.statusCode ?? 0, body });
      });
    });
    req.on("error", reject);
    req.end(init.body);
  });
}

const targets = {
  html: await get(`/piece/${slug}`),
  rsc: await get(`/piece/${slug}`, { headers: { RSC: "1" } }),
  stock: await get(`/api/storefront/stock?piece=${slug}`),
};

/** @type {string[]} */
const problems = [];
for (const [name, { status, body }] of Object.entries(targets)) {
  console.log(`  ${name.padEnd(6)} ${status} ${body.length} bytes`);
  if (status !== 200) problems.push(`${name}: HTTP ${status}`);
}

// A bag summary needs a real variant id: take the first from the stock response.
const stock = JSON.parse(targets.stock.body || "{}");
const variant = Object.keys(stock.variants ?? {})[0];
if (variant) {
  const bag = await get("/api/bag/summary", {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify({ lines: [{ piece: slug, variant, quantity: 1 }] }),
  });
  console.log(`  bag    ${bag.status} ${bag.body.length} bytes`);
  /** @type {Record<string, { status: number, body: string }>} */ (targets).bag = bag;
}

for (const [name, { body }] of Object.entries(targets)) {
  for (const key of FORBIDDEN_DTO_KEYS) {
    // As a JSON key, escaped or not (RSC payloads escape quotes inside strings).
    if (new RegExp(`\\\\?"${key}\\\\?"\\s*:`).test(body)) problems.push(`${name}: forbidden key "${key}"`);
  }
  for (const value of deny) if (body.includes(value)) problems.push(`${name}: denied value "${value}"`);
}

report("payload probe", problems, `${Object.keys(targets).length} responses for ${host}/piece/${slug} carry no forbidden keys${deny.length ? ` or denied values (${deny.join(", ")})` : ""}`);
