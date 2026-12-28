/**
 * Cut-out measurements for publish (BIBLE §3, DESIGN_SYSTEM §4), on raw
 * RGBA pixels so they are testable without image files:
 *
 * - hook tip: the topmost opaque row (x = middle of that row's opaque run)
 * - hook share: rows from the tip down to the shoulders (first row wider
 *   than SHOULDER of the widest row), as a share of the garment height;
 *   publish rejects > 12%
 * - aspect r = width / height of the opaque box → the wide-garment rule
 * - light side: which half of the garment is brighter (BIBLE light comes
 *   from the left; a right-lit photo is flagged, never auto-mirrored)
 * - trim: transparent rows above the hook tip (the station hangs the image
 *   from its top edge, so publish trims them)
 */

import { WIDE, stationFit } from "../../src/worlds/stories/b-shutter/stations.js";

/** @typedef {{ width: number, height: number, data: Uint8Array | Uint8ClampedArray | Buffer }} Rgba */

/** Alpha at or above this counts as garment. */
export const OPAQUE = 128;
/** The hook ends where a row first reaches this share of the widest row. */
export const SHOULDER = 0.35;
/** Brightness difference (0–1) needed to call a light side. */
export const LIGHT_DELTA = 0.04;

/**
 * Opaque pixels per row: count, first and last x.
 * @param {Rgba} img
 * @returns {{ n: number, x0: number, x1: number }[]}
 */
function rows(img) {
  const out = [];
  for (let y = 0; y < img.height; y++) {
    let n = 0;
    let x0 = -1;
    let x1 = -1;
    for (let x = 0; x < img.width; x++) {
      if (img.data[(y * img.width + x) * 4 + 3] >= OPAQUE) {
        n++;
        if (x0 < 0) x0 = x;
        x1 = x;
      }
    }
    out.push({ n, x0, x1 });
  }
  return out;
}

/**
 * Measure a cut-out.
 * @param {Rgba} img
 * @returns {{ empty: true } | { empty: false, box: { left: number, top: number, right: number, bottom: number },
 *   hookTip: { x: number, y: number }, hookShare: number, aspect: number, trimTop: number,
 *   lightSide: "left" | "right" | null, fit: "fits" | "height-bound" | "off-station" }}
 */
export function measureCutout(img) {
  const r = rows(img);
  const top = r.findIndex((row) => row.n > 0);
  if (top < 0) return { empty: true };
  let bottom = top;
  let left = img.width;
  let right = 0;
  let widest = 0;
  r.forEach((row, y) => {
    if (!row.n) return;
    bottom = y;
    left = Math.min(left, row.x0);
    right = Math.max(right, row.x1);
    widest = Math.max(widest, row.x1 - row.x0 + 1);
  });
  const height = bottom - top + 1;
  const width = right - left + 1;

  let shoulder = top;
  while (shoulder <= bottom && r[shoulder].x1 - r[shoulder].x0 + 1 < SHOULDER * widest) shoulder++;

  // light side: mean luminance of opaque pixels in each half of the box
  const mid = left + width / 2;
  const sum = { l: 0, ln: 0, r: 0, rn: 0 };
  for (let y = top; y <= bottom; y++) {
    for (let x = left; x <= right; x++) {
      const i = (y * img.width + x) * 4;
      if (img.data[i + 3] < OPAQUE) continue;
      const lum = (0.2126 * img.data[i] + 0.7152 * img.data[i + 1] + 0.0722 * img.data[i + 2]) / 255;
      if (x < mid) (sum.l += lum), sum.ln++;
      else (sum.r += lum), sum.rn++;
    }
  }
  const l = sum.ln ? sum.l / sum.ln : 0;
  const rr = sum.rn ? sum.r / sum.rn : 0;
  const lightSide = Math.abs(l - rr) < LIGHT_DELTA ? null : l > rr ? "left" : "right";
  const aspect = width / height;

  return {
    empty: false,
    box: { left, top, right, bottom },
    hookTip: { x: Math.round((r[top].x0 + r[top].x1) / 2), y: top },
    hookShare: (shoulder - top) / height,
    aspect,
    trimTop: top,
    lightSide,
    fit: stationFit({ aspect }),
  };
}

/**
 * Publish verdict: errors block publishing, warnings go to the owner.
 * @param {ReturnType<typeof measureCutout>} m
 * @returns {{ errors: string[], warnings: string[] }}
 */
export function verdict(m) {
  if (m.empty) return { errors: ["no opaque pixels: not a cut-out"], warnings: [] };
  const errors = [];
  const warnings = [];
  if (m.hookShare > WIDE.maxHook) errors.push(`hook is ${(m.hookShare * 100).toFixed(1)}% of the height (max ${WIDE.maxHook * 100}%)`);
  if (m.fit === "off-station") errors.push(`aspect ${m.aspect.toFixed(3)} > ${WIDE.heightBound}: needs a hung station pose, or stays off stations`);
  if (m.fit === "height-bound") warnings.push(`aspect ${m.aspect.toFixed(3)}: height-bound, ≤ ${WIDE.maxBleed * 100}% bleed per side`);
  if (m.lightSide === "right") warnings.push("lit from the right; the shop's light comes from the left (reshoot, or the owner approves a mirror)");
  if (m.lightSide === null) warnings.push("light side unclear (flat light)");
  if (m.trimTop > 0) warnings.push(`trim ${m.trimTop}px of empty rows above the hook tip`);
  return { errors, warnings };
}

/**
 * Blur radius for the baked wall shadow: softness 0–1 scaled by the image
 * height (softness 0.6 on a 2000 px cut-out ≈ sigma 12).
 * @param {number} softness
 * @param {number} height px
 * @returns {number}
 */
export function shadowSigma(softness, height) {
  return Math.max(0.3, Math.round(softness * height * 0.01 * 10) / 10);
}
