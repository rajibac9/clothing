/**
 * Plate QA (BIBLE §5) on the exports listed in a plate manifest.
 *
 *   node scripts/plate-qa.mjs [public/assets/story/b-shutter/concrete]
 *
 * Checks every plate at both sizes (decoded from the AVIF that ships) and
 * exits 1 if any check fails. The shutter-box shadow on P1/P2 is exempt from
 * the pure-black rule (BIBLE §5).
 */

import { readFileSync } from "node:fs";
import { join } from "node:path";
import sharp from "sharp";
import { exportWindow } from "../src/scenes/plates/crop.js";
import { CROPS, K01, PLATE_CROP, PLATES } from "../src/worlds/stories/b-shutter/plates.js";
import { qaPlate } from "./lib/plate-qa.mjs";

const dir = process.argv.slice(2).find((a) => !a.startsWith("--")) ?? "public/assets/story/b-shutter/concrete";
/** @type {import("./lib/make-plates.mjs").PlateManifest} */
const manifest = JSON.parse(readFileSync(join(dir, "manifest.json"), "utf8"));

let failed = 0;
for (const [id, entry] of Object.entries(manifest.plates)) {
  for (const vp of /** @type {const} */ (["phone", "desktop"])) {
    const file = entry[vp];
    const { data, info } = await sharp(join(dir, file.avif)).ensureAlpha().raw().toBuffer({ resolveWithObject: true });
    const cropKey = /** @type {Record<string, keyof typeof CROPS>} */ (PLATE_CROP)[id];
    const win = exportWindow(PLATES[id], CROPS[cropKey][vp]);
    // the shutter box in export pixels (master units → window → px)
    const toPx = (/** @type {{ x: number, y: number, w: number, h: number }} */ r) => ({
      x: ((r.x / 1000 - win.x0) / (win.x1 - win.x0)) * info.width,
      y: ((r.y / 1000 - win.y0) / (win.y1 - win.y0)) * info.height,
      w: (r.w / 1000 / (win.x1 - win.x0)) * info.width,
      h: (r.h / 1000 / (win.y1 - win.y0)) * info.height,
    });
    const exempt = id === "P1" || id === "P2" ? [toPx(K01.box)] : [];
    const results = qaPlate({ width: info.width, height: info.height, channels: 4, data }, { plateId: id, exempt });
    for (const r of results) {
      if (!r.pass) failed++;
      console.log(`${r.pass ? "✓" : "✗"} ${id} ${vp}: ${r.check} ${r.value} (${r.limit})`);
    }
  }
}
console.log(failed ? `✗ ${failed} check(s) failed` : `✓ plate QA: ${Object.keys(manifest.plates).length} plate(s) within BIBLE §5`);
process.exit(failed ? 1 : 0);
