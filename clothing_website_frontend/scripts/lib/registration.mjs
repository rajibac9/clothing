/**
 * Registration for inpainted keys (PROMPTS §1.7, research note Q2 finding 2).
 * No candidate tool guarantees a pixel-exact masked edit, so the delivered
 * K01b is built by code: K01a everywhere, with the tool's edit used only
 * inside the opening rectangle (feathered inward, so every pixel outside the
 * rectangle stays K01a's). `diffOutsideRect` proves it. Raw RGBA in, raw
 * RGBA out, so this is testable without image files.
 */

/** @typedef {{ width: number, height: number, data: Uint8Array | Uint8ClampedArray | Buffer }} Rgba */
/** @typedef {{ x: number, y: number, w: number, h: number }} Rect */

/** @param {Rect} r @param {number} x @param {number} y */
const inside = (r, x, y) => x >= r.x && x < r.x + r.w && y >= r.y && y < r.y + r.h;

/**
 * @param {Rgba} a
 * @param {Rgba} b
 */
function sameSize(a, b) {
  if (a.width !== b.width || a.height !== b.height) throw new Error(`size mismatch: ${a.width}×${a.height} vs ${b.width}×${b.height}`);
}

/**
 * Pixels outside `rect` that differ between a and b.
 * @param {Rgba} a
 * @param {Rgba} b
 * @param {Rect} rect px
 * @returns {{ changed: number, maxDelta: number }}
 */
export function diffOutsideRect(a, b, rect) {
  sameSize(a, b);
  let changed = 0;
  let maxDelta = 0;
  for (let y = 0; y < a.height; y++) {
    for (let x = 0; x < a.width; x++) {
      if (inside(rect, x, y)) continue;
      const i = (y * a.width + x) * 4;
      let d = 0;
      for (let c = 0; c < 4; c++) d = Math.max(d, Math.abs(a.data[i + c] - b.data[i + c]));
      if (d > 0) changed++;
      maxDelta = Math.max(maxDelta, d);
    }
  }
  return { changed, maxDelta };
}

/**
 * base outside `rect`, edit inside it, blended over `feather` px just inside
 * the rectangle's edge.
 * @param {Rgba} base
 * @param {Rgba} edit
 * @param {Rect} rect px (integers)
 * @param {number} [feather] px
 * @returns {Rgba}
 */
export function mergeInsideRect(base, edit, rect, feather = 2) {
  sameSize(base, edit);
  const data = new Uint8Array(base.data);
  for (let y = Math.max(0, rect.y); y < Math.min(base.height, rect.y + rect.h); y++) {
    for (let x = Math.max(0, rect.x); x < Math.min(base.width, rect.x + rect.w); x++) {
      const edge = Math.min(x - rect.x, rect.x + rect.w - 1 - x, y - rect.y, rect.y + rect.h - 1 - y);
      const t = feather > 0 ? Math.min(1, (edge + 1) / (feather + 1)) : 1;
      const i = (y * base.width + x) * 4;
      for (let c = 0; c < 4; c++) data[i + c] = Math.round(base.data[i + c] * (1 - t) + edit.data[i + c] * t);
    }
  }
  return { width: base.width, height: base.height, data };
}

/**
 * A master-unit rectangle (0–1000) in pixels of a square master.
 * @param {Rect} r
 * @param {number} size px
 * @returns {Rect}
 */
export function masterRectPx(r, size) {
  const s = size / 1000;
  const x = Math.round(r.x * s);
  const y = Math.round(r.y * s);
  return { x, y, w: Math.round((r.x + r.w) * s) - x, h: Math.round((r.y + r.h) * s) - y };
}
