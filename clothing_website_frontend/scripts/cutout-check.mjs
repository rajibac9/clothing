/**
 * Publish check for garment cut-outs (BIBLE §3): hook tip, hook ≤ 12% of
 * height, aspect and the wide-garment rule, light side, empty rows to trim.
 *
 *   node scripts/cutout-check.mjs <file.png|dir> [...] [--json]
 *
 * Exits 1 if any cut-out has an error. Never edits images.
 */

import { readdirSync, statSync } from "node:fs";
import { extname, join } from "node:path";
import sharp from "sharp";
import { measureCutout, verdict } from "./lib/cutout.mjs";

const args = process.argv.slice(2);
const json = args.includes("--json");
const IMAGE = new Set([".png", ".webp", ".avif", ".tif", ".tiff"]);

/** @param {string} p @returns {string[]} */
const expand = (p) =>
  statSync(p).isDirectory()
    ? readdirSync(p).flatMap((f) => expand(join(p, f)))
    : IMAGE.has(extname(p).toLowerCase())
      ? [p]
      : [];

const files = args.filter((a) => !a.startsWith("--")).flatMap(expand);
if (!files.length) {
  console.error("usage: node scripts/cutout-check.mjs <file.png|dir> [...] [--json]");
  process.exit(2);
}

let failed = 0;
const report = [];
for (const file of files) {
  const { data, info } = await sharp(file).ensureAlpha().raw().toBuffer({ resolveWithObject: true });
  const m = measureCutout({ width: info.width, height: info.height, data });
  const v = verdict(m);
  if (v.errors.length) failed++;
  report.push({ file, m, ...v });
}

if (json) console.log(JSON.stringify(report.map(({ file, m, errors, warnings }) => ({ file, ...m, errors, warnings })), null, 2));
else {
  for (const r of report) {
    const m = r.m;
    const head = m.empty ? "empty" : `r ${m.aspect.toFixed(3)} · hook ${(m.hookShare * 100).toFixed(1)}% · light ${m.lightSide ?? "?"} · ${m.fit}`;
    console.log(`${r.errors.length ? "✗" : "✓"} ${r.file}  ${head}`);
    for (const e of r.errors) console.log(`    error: ${e}`);
    for (const w of r.warnings) console.log(`    note:  ${w}`);
  }
}
process.exit(failed ? 1 : 0);
