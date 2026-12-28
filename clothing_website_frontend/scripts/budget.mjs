/**
 * Gate: transfer budgets for prerendered pages (run after `next build`).
 *
 * For each prerendered HTML file in .next/server/app, sums the gzip size of
 * the HTML itself, every script and stylesheet it references from
 * /_next/static. M0 measures what exists (HTML + JS + CSS); plates, frames
 * and fonts join the sum as they are added (ADR 0008 budgets).
 */

import { existsSync, readFileSync, readdirSync } from "node:fs";
import { join } from "node:path";
import { gzipSync } from "node:zlib";
import { ROOT, report } from "./lib/files.mjs";

const KB = 1024;
/** ADR 0008 / ARCHITECTURE budgets, gzip bytes. */
const BUDGET = {
  preThreeJs: 150 * KB, // all JS before the 3D chunk
  t0BeforeLoad: 450 * KB, // everything T0 needs before `load`, hero cut-out included
};

const appDir = join(ROOT, ".next/server/app");
if (!existsSync(appDir)) {
  console.error("✗ budget: no .next build found; run `npm run build` first");
  process.exit(1);
}

const gz = (/** @type {Buffer | string} */ data) => gzipSync(data, { level: 9 }).length;
const staticSize = new Map();
/** @param {string} url */
function assetSize(url) {
  if (!staticSize.has(url)) {
    const file = join(ROOT, ".next", url.replace(/^\/_next\//, "").split("?")[0]);
    staticSize.set(url, existsSync(file) ? gz(readFileSync(file)) : 0);
  }
  return staticSize.get(url);
}

/** @type {string[]} */
const problems = [];
// Store pages only: skip framework pages (_not-found, _global-error) and the empty [site] fallback shell.
const pages = readdirSync(appDir, { recursive: true, encoding: "utf8" })
  .filter((f) => f.endsWith(".html") && !/(^|[\\/])[_[]/.test(f));

for (const page of pages) {
  const html = readFileSync(join(appDir, page), "utf8");
  const urls = (/** @type {RegExp} */ re) => [...new Set([...html.matchAll(re)].map((m) => m[1]))];
  // noModule scripts are only fetched by pre-ES2017 browsers; modern phones skip them.
  const moduleScripts = [...html.matchAll(/<script\b[^>]*>/g)].map((m) => m[0]).filter((tag) => !/\bnoModule\b/i.test(tag));
  const js = [...new Set(moduleScripts.map((tag) => /src="(\/_next\/static\/[^"]+)"/.exec(tag)?.[1]).filter(Boolean))]
    .reduce((n, u) => n + assetSize(/** @type {string} */ (u)), 0);
  const css = urls(/<link[^>]+href="(\/_next\/static\/[^"]+\.css[^"]*)"/g).reduce((n, u) => n + assetSize(u), 0);
  const doc = gz(html);
  const total = doc + js + css;
  console.log(`  ${page.padEnd(32)} html ${(doc / KB).toFixed(1)} KB · js ${(js / KB).toFixed(1)} KB · css ${(css / KB).toFixed(1)} KB · total ${(total / KB).toFixed(1)} KB (gzip)`);
  if (js > BUDGET.preThreeJs) problems.push(`${page}: JS ${(js / KB).toFixed(1)} KB > ${BUDGET.preThreeJs / KB} KB`);
  if (total > BUDGET.t0BeforeLoad) problems.push(`${page}: total ${(total / KB).toFixed(1)} KB > ${BUDGET.t0BeforeLoad / KB} KB`);
}

if (!pages.length) problems.push("no prerendered HTML found in .next/server/app");
report("budget", problems, `${pages.length} page(s) within JS ≤ ${BUDGET.preThreeJs / KB} KB and T0 ≤ ${BUDGET.t0BeforeLoad / KB} KB`);
