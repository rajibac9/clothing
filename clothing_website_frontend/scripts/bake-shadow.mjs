/**
 * Bake the T0 wall shadow for a cut-out (BIBLE §3, §7): the cut-out's alpha,
 * blurred by the station's softness, saved as a mask PNG beside it
 * (`<name>.shadow.png`). The site colours it with --ink through CSS
 * `mask-image`, so no colour is baked in, and offsets it by the derived
 * light at runtime (src/scenes/engine/shadow.js). Runs at publish.
 *
 *   node scripts/bake-shadow.mjs <cutout.png> [--dressing=concrete|textile] [--softness=0..1]
 *
 * Softness comes from the store's dressing (stations.js LIGHT, BIBLE §3 rev
 * 1.2: concrete 0.4, textile 0.8); --softness overrides it for tests.
 */

import { basename, dirname, extname, join } from "node:path";
import sharp from "sharp";
import { LIGHT } from "../src/worlds/stories/b-shutter/stations.js";
import { shadowSigma } from "./lib/cutout.mjs";

const file = process.argv[2];
const arg = (/** @type {string} */ name) => process.argv.find((a) => a.startsWith(`--${name}=`))?.split("=")[1];
const dressing = arg("dressing") ?? "concrete";
const light = /** @type {Record<string, { softness: number }>} */ (LIGHT)[dressing];
const softness = arg("softness") !== undefined ? Number(arg("softness")) : light?.softness;
if (!file || !light || softness === undefined || !(softness >= 0 && softness <= 1)) {
  console.error("usage: node scripts/bake-shadow.mjs <cutout.png> [--dressing=concrete|textile] [--softness=0..1]");
  process.exit(2);
}

const img = sharp(file).ensureAlpha();
const { width = 0, height = 0 } = await img.metadata();
const alpha = await img.extractChannel("alpha").blur(shadowSigma(softness, height)).toBuffer();
const out = join(dirname(file), `${basename(file, extname(file))}.shadow.png`);
// A mask: every pixel the same flat value, the blurred alpha decides coverage.
await sharp({ create: { width, height, channels: 3, background: { r: 0, g: 0, b: 0 } } })
  .joinChannel(alpha)
  .png({ compressionLevel: 9 })
  .toFile(out);
console.log(`shadow mask → ${out} (sigma ${shadowSigma(softness, height)})`);
