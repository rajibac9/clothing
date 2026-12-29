/**
 * Composite preview (M4 prep, ADR 0014): every station pose of scenario B at
 * 390×780 and 1440×900. Each panel shows the plate, the bar, the dock area
 * and a real cut-out hung where the page hangs it, with its derived wall
 * shadow. Output: one PNG per panel plus a contact sheet. This is the V2
 * "does it look pasted?" check, run before and after M4 stills exist.
 *
 *   node scripts/composite-preview.mjs [--world=closet-nepal] [--cutout=photo.png]
 *        [--plates=dir] [--out=reports/composite]
 *
 * --cutout   a real garment photo, already cut out (transparent PNG/WebP).
 *            Without one, the garment box is drawn as an outline. This tool
 *            never makes a garment (law 7).
 * --plates   folder of approved square masters named <plateId>.png|webp|avif
 *            (P3, P4, P4B). Without it, the placeholder plates are used.
 */

import { mkdirSync, readFileSync, writeFileSync } from "node:fs";
import { join } from "node:path";
import { DEFAULT_DRESSING } from "../src/worlds/stories/b-shutter/index.js";
import { lightLabel, litStation, STATIONS, stationFit } from "../src/worlds/stories/b-shutter/stations.js";
import { contactSheet, renderPanel, VIEWPORTS } from "./lib/composite.mjs";

const arg = (/** @type {string} */ name) => process.argv.find((a) => a.startsWith(`--${name}=`))?.slice(name.length + 3);
const world = arg("world") ?? "closet-nepal";
const cutout = arg("cutout");
const platesDir = arg("plates");
const outDir = join(arg("out") ?? "reports/composite", world);

const fixture = JSON.parse(readFileSync(new URL(`../src/worlds/fixtures/${world}.json`, import.meta.url), "utf8"));
const tokens = fixture.tokens;
// the world's dressing sets the light (BIBLE §3 rev 1.2): concrete hard, textile soft
const dressing = fixture.scene?.dressing ?? DEFAULT_DRESSING[/** @type {keyof typeof DEFAULT_DRESSING} */ (fixture.archetype)];
mkdirSync(outDir, { recursive: true });

if (cutout) {
  const { default: sharp } = await import("sharp");
  const { width = 0, height = 0, hasAlpha } = await sharp(cutout).metadata();
  if (!hasAlpha) console.warn(`! ${cutout} has no alpha channel: is it cut out?`);
  console.log(`cut-out ${width}×${height}, aspect ${(width / height).toFixed(3)} → ${stationFit({ w: width, h: height })}`);
}

/** @type {{ png: Buffer, width: number, height: number, label: string }[][]} */
const rows = [[], []];
for (const base of Object.values(STATIONS)) {
  const spec = litStation(base, dressing);
  console.log(`${spec.id} light (${dressing}): ${lightLabel(spec)}`);
  // phone ignores the desktop pose, so one phone panel per station
  const phone = await renderPanel({ spec, pose: spec.anchor.desktop[0], viewport: VIEWPORTS.phone, tokens, cutout, platesDir });
  rows[0].push(phone);
  writeFileSync(join(outDir, `${spec.id}-phone.png`), phone.png);
  for (const [i, pose] of spec.anchor.desktop.entries()) {
    const label = `${spec.id}${spec.anchor.desktop.length > 1 ? ` pose ${i} (x ${pose.x})` : ""} · 1440×900`;
    const desk = await renderPanel({ spec, pose, viewport: VIEWPORTS.desktop, tokens, cutout, platesDir, label });
    rows[1].push(desk);
    writeFileSync(join(outDir, `${spec.id}-desktop-${i}.png`), desk.png);
    const b = desk.placement.box;
    console.log(`${label}: box x ${Math.round(b.x)}–${Math.round(b.x + b.w)} (${Math.round(b.w)} px), dock ${Math.round(desk.placement.dock.x)}–${Math.round(desk.placement.dock.x + desk.placement.dock.w)}`);
  }
}

const sheet = await contactSheet(rows, { tokens, rowHeight: [520, 300] });
writeFileSync(join(outDir, "sheet.png"), sheet.png);
console.log(`${rows.flat().length} panels + sheet.png (${sheet.width}×${sheet.height}) → ${outDir}`);
console.log(`plates: ${platesDir ? `masters from ${platesDir} where present, else placeholders` : "placeholders"}; cut-out: ${cutout ?? "none (outline)"}`);
