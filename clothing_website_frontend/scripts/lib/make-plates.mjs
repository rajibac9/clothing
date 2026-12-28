/**
 * Master → real plate exports (M5, ADR 0016). For each plate:
 * the export window (BIBLE §2 crop, extended to the plate's authored
 * extent) is cut from the master, resized with Lanczos (non-generative) to
 * the phone and desktop sizes, and encoded as AVIF and WebP. P2 is cut from
 * K01a with everything outside the opening made transparent. The manifest
 * records sizes, file names, real byte counts and the master's hash.
 *
 * Masters are named by plate: P1 (= K01b), P2 (= K01a), P3 (K02), P4 (K03),
 * P4B (K04), P5 and P6 (the K09 split; P6 is 1.4× as tall as wide).
 */

import { createHash } from "node:crypto";
import sharp from "sharp";
import { exportWindow } from "../../src/scenes/plates/crop.js";
import { CROPS, PLATE_CROP, PLATE_EXPORT, PLATES } from "../../src/worlds/stories/b-shutter/plates.js";
import { masterRectPx } from "./registration.mjs";

/** PROMPTS §1.1: masters are at least 2048 px wide. */
export const MIN_MASTER = 2048;

/** Encoder settings (plaster and sky compress well; checked against BIBLE §6 at V3). */
export const ENCODE = Object.freeze({ avif: { quality: 50, effort: 4 }, webp: { quality: 72, effort: 5 } });

/**
 * @typedef {{ w: number, h: number, avif: string, webp: string, bytes: { avif: number, webp: number } }} PlateFile
 * @typedef {{ phone: PlateFile, desktop: PlateFile, master: { width: number, height: number, sha256: string } }} PlateEntry
 * @typedef {{ story: "b-shutter", dressing: string, version: 1, created: string, plates: Record<string, PlateEntry> }} PlateManifest
 */

/**
 * Export one plate.
 * @param {string} id plate id (P1 … P6)
 * @param {Buffer} master encoded master image
 * @param {{ minWidth?: number }} [o]
 * @returns {Promise<{ entry: PlateEntry, files: { name: string, data: Buffer }[] }>}
 */
export async function exportPlate(id, master, { minWidth = MIN_MASTER } = {}) {
  const plate = PLATES[id];
  const cropKey = /** @type {Record<string, keyof typeof CROPS>} */ (PLATE_CROP)[id];
  if (!plate || !cropKey) throw new Error(`unknown plate ${id}`);
  const crops = CROPS[cropKey];
  const meta = await sharp(master).metadata();
  const W = meta.width ?? 0;
  const H = meta.height ?? 0;
  const expectH = Math.round(W * Math.max(1, plate.extent?.y1 ?? 1));
  if (W < minWidth) throw new Error(`${id}: master is ${W} px wide; needs ≥ ${minWidth} (PROMPTS §1.1)`);
  if (Math.abs(H - expectH) > 1) throw new Error(`${id}: master is ${W}×${H}; expected ${W}×${expectH}`);

  let src = sharp(master).ensureAlpha();
  if (plate.clip) {
    // the shutter layer: K01a inside the opening, transparent outside
    const r = masterRectPx(plate.clip, W);
    const mask = Buffer.alloc(W * H);
    for (let y = r.y; y < r.y + r.h; y++) mask.fill(255, y * W + r.x, y * W + r.x + r.w);
    // sharp runs removeAlpha late in its pipeline, so take RGB first, then join the mask
    const rgb = await sharp(master).removeAlpha().raw().toBuffer();
    src = sharp(rgb, { raw: { width: W, height: H, channels: 3 } }).joinChannel(mask, { raw: { width: W, height: H, channels: 1 } });
  }
  const base = await src.png().toBuffer();
  const sha256 = createHash("sha256").update(master).digest("hex");

  /** @type {{ name: string, data: Buffer }[]} */
  const files = [];
  /** @type {Record<string, PlateFile>} */
  const out = {};
  for (const vp of /** @type {const} */ (["phone", "desktop"])) {
    const crop = crops[vp];
    const win = exportWindow(plate, crop);
    const left = Math.round(win.x0 * W);
    const top = Math.round(win.y0 * W);
    const width = Math.round(win.x1 * W) - left;
    const height = Math.round(win.y1 * W) - top;
    if (top + height > H) throw new Error(`${id}: ${vp} window runs past the master (${top + height} > ${H})`);
    const size = PLATE_EXPORT[vp];
    const w = size.width;
    const h = Math.round((size.height * (win.y1 - win.y0)) / (crop.y1 - crop.y0));
    const resized = await sharp(base).extract({ left, top, width, height }).resize(w, h, { fit: "fill", kernel: "lanczos3" }).png().toBuffer();
    const avif = await sharp(resized).avif(ENCODE.avif).toBuffer();
    const webp = await sharp(resized).webp(ENCODE.webp).toBuffer();
    const names = { avif: `${id}.${vp}.avif`, webp: `${id}.${vp}.webp` };
    files.push({ name: names.avif, data: avif }, { name: names.webp, data: webp });
    out[vp] = { w, h, ...names, bytes: { avif: avif.length, webp: webp.length } };
  }
  return { entry: { phone: out.phone, desktop: out.desktop, master: { width: W, height: H, sha256 } }, files };
}

/**
 * Plate bytes the T0 set and the whole walk carry (BIBLE §6), AVIF, in KB.
 * @param {Record<string, PlateEntry>} plates
 */
export function plateBudget(plates) {
  const kb = (/** @type {string[]} */ ids, /** @type {"phone" | "desktop"} */ vp) =>
    Math.round(ids.reduce((s, id) => s + (plates[id]?.[vp].bytes.avif ?? 0), 0) / 102.4) / 10;
  const t0 = ["P1", "P2", "P3"];
  const all = Object.keys(plates);
  return {
    t0: { phone: kb(t0, "phone"), desktop: kb(t0, "desktop") },
    walk: { phone: kb(all, "phone"), desktop: kb(all, "desktop") },
    // BIBLE §6 estimates for the same plates (P1 + P2 + P3)
    t0Estimate: { phone: 200, desktop: 150 },
  };
}

/**
 * Whether story/APPROVALS.md has a keyframes (or plates) row for this
 * dressing. Shipping plates into public/ needs one (CLAUDE.md).
 * @param {string} approvalsMd
 * @param {string} dressing
 * @returns {boolean}
 */
export function hasApproval(approvalsMd, dressing) {
  return approvalsMd
    .split("\n")
    .filter((l) => l.trim().startsWith("|") && !/^\|\s*-/.test(l.trim()) && !/^\|\s*Date\s*\|/i.test(l.trim()))
    .some((l) => {
      const cells = l.split("|").map((c) => c.trim().toLowerCase());
      const step = cells[3] ?? "";
      return /keyframes|plates/.test(step) && cells.join(" ").includes(dressing.toLowerCase());
    });
}
