/**
 * Build a registered inpaint (PROMPTS §1.7, Q2 research note finding 2):
 * the delivered key is the base everywhere except inside the rectangle,
 * where the tool's edit is used (feathered 2 px inward). Then it proves
 * nothing outside the rectangle changed, and exits 1 if anything did.
 *
 *   node scripts/register-inpaint.mjs <K01a> <K01b-edit> <out.png> [--rect=365,372,270,292] [--feather=2]
 *
 * --rect is in master units (0–1000); the default is K01's opening.
 * Only for approved generations (story/APPROVALS.md); tested on synthetic images.
 */

import sharp from "sharp";
import { K01 } from "../src/worlds/stories/b-shutter/plates.js";
import { diffOutsideRect, masterRectPx, mergeInsideRect } from "./lib/registration.mjs";

const [baseFile, editFile, outFile] = process.argv.slice(2).filter((a) => !a.startsWith("--"));
const rectArg = process.argv.find((a) => a.startsWith("--rect="))?.slice(7);
const feather = Number(process.argv.find((a) => a.startsWith("--feather="))?.slice(10) ?? 2);
if (!baseFile || !editFile || !outFile) {
  console.error("usage: node scripts/register-inpaint.mjs <base> <edit> <out.png> [--rect=x,y,w,h] [--feather=2]");
  process.exit(2);
}
const [x, y, w, h] = rectArg ? rectArg.split(",").map(Number) : [K01.opening.x, K01.opening.y, K01.opening.w, K01.opening.h];

/** @param {string} f */
const raw = async (f) => {
  const { data, info } = await sharp(f).ensureAlpha().raw().toBuffer({ resolveWithObject: true });
  return { width: info.width, height: info.height, data };
};
const base = await raw(baseFile);
const edit = await raw(editFile);
if (base.width !== base.height) throw new Error(`base must be a square master (got ${base.width}×${base.height})`);
const rect = masterRectPx({ x, y, w, h }, base.width);
const out = mergeInsideRect(base, edit, rect, feather);
const check = diffOutsideRect(base, out, rect);
await sharp(Buffer.from(out.data), { raw: { width: out.width, height: out.height, channels: 4 } }).png().toFile(outFile);
const outsideEdit = diffOutsideRect(base, edit, rect);
console.log(`rect px ${rect.x},${rect.y} ${rect.w}×${rect.h}; the tool's edit changed ${outsideEdit.changed} px outside it (discarded)`);
console.log(check.changed === 0 ? `✓ ${outFile}: identical to the base outside the rectangle` : `✗ ${check.changed} px differ outside the rectangle`);
process.exit(check.changed === 0 ? 0 : 1);
