/**
 * Make real plates from approved masters (M5, ADR 0016).
 *
 *   node scripts/make-plates.mjs --dressing=concrete [--in=story/masters/b-shutter/concrete]
 *        [--out=public/assets/story/b-shutter/concrete] [--min=2048] [--date=YYYY-MM-DD]
 *
 * Reads <plateId>.(png|webp|tif|tiff) masters, writes AVIF + WebP exports
 * and manifest.json, and prints plate bytes against the BIBLE §6 estimates.
 * Writing into public/assets/story/ needs a keyframes/plates row for the dressing in
 * story/APPROVALS.md; any other --out (a temp folder) does not.
 * Missing masters are skipped: the page keeps those plates' placeholders.
 */

import { existsSync, mkdirSync, readFileSync, writeFileSync } from "node:fs";
import { join, resolve } from "node:path";
import { PLATES } from "../src/worlds/stories/b-shutter/plates.js";
import { exportPlate, hasApproval, MIN_MASTER, plateBudget } from "./lib/make-plates.mjs";

const arg = (/** @type {string} */ n) => process.argv.find((a) => a.startsWith(`--${n}=`))?.slice(n.length + 3);
const dressing = arg("dressing");
if (!dressing) {
  console.error("usage: node scripts/make-plates.mjs --dressing=<concrete|textile> [--in=dir] [--out=dir] [--min=2048] [--date=YYYY-MM-DD]");
  process.exit(2);
}
const inDir = arg("in") ?? join("story/masters/b-shutter", dressing);
const outDir = arg("out") ?? join("public/assets/story/b-shutter", dressing);
const minWidth = Number(arg("min") ?? MIN_MASTER);
const created = arg("date") ?? new Date().toISOString().slice(0, 10);

if (resolve(outDir).startsWith(resolve("public/assets/story"))) {
  const approvals = existsSync("story/APPROVALS.md") ? readFileSync("story/APPROVALS.md", "utf8") : "";
  if (!hasApproval(approvals, dressing)) {
    console.error(`✗ no keyframes/plates row for "${dressing}" in story/APPROVALS.md: refusing to write into ${outDir}`);
    process.exit(1);
  }
}

mkdirSync(outDir, { recursive: true });
/** @type {Record<string, import("./lib/make-plates.mjs").PlateEntry>} */
const plates = {};
for (const id of Object.keys(PLATES)) {
  const file = ["png", "webp", "tif", "tiff"].map((e) => join(inDir, `${id}.${e}`)).find((f) => existsSync(f));
  if (!file) {
    console.warn(`  - ${id}: no master in ${inDir}, placeholder stays`);
    continue;
  }
  const { entry, files } = await exportPlate(id, readFileSync(file), { minWidth });
  for (const f of files) writeFileSync(join(outDir, f.name), f.data);
  plates[id] = entry;
  const k = (/** @type {number} */ b) => `${(b / 1024).toFixed(1)} KB`;
  console.log(`  ✓ ${id}: phone ${entry.phone.w}×${entry.phone.h} ${k(entry.phone.bytes.avif)} avif · desktop ${entry.desktop.w}×${entry.desktop.h} ${k(entry.desktop.bytes.avif)} avif`);
}

/** @type {import("./lib/make-plates.mjs").PlateManifest} */
const manifest = { story: "b-shutter", dressing, version: 1, created, plates };
writeFileSync(join(outDir, "manifest.json"), `${JSON.stringify(manifest, null, 2)}\n`);
const b = plateBudget(plates);
console.log(`T0 plates (P1+P2+P3, avif): phone ${b.t0.phone} KB (BIBLE est. ${b.t0Estimate.phone}) · desktop ${b.t0.desktop} KB (est. ${b.t0Estimate.desktop})`);
console.log(`all plates: phone ${b.walk.phone} KB · desktop ${b.walk.desktop} KB → ${join(outDir, "manifest.json")}`);
