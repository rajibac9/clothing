/**
 * Crop maths: place master-coordinate things (plates, signboards) so the
 * crop window fills the frame. Phone and desktop crops become CSS custom
 * properties; walk.module.css picks one per breakpoint.
 */

/**
 * CSS box (percent of the frame) for a master-space rectangle seen through a crop.
 * @param {{ x: number, y: number, w: number, h: number }} rect Master units 0–1000.
 * @param {import("@/worlds/stories/b-shutter/plates.js").Crop} crop
 * @returns {{ left: number, top: number, width: number, height: number }} Percent of the frame.
 */
export function rectInCrop(rect, crop) {
  const cw = crop.x1 - crop.x0;
  const ch = crop.y1 - crop.y0;
  return {
    left: ((rect.x / 1000 - crop.x0) / cw) * 100,
    top: ((rect.y / 1000 - crop.y0) / ch) * 100,
    width: (rect.w / 1000 / cw) * 100,
    height: (rect.h / 1000 / ch) * 100,
  };
}

const r = (/** @type {number} */ n) => `${Math.round(n * 1000) / 1000}%`;

/**
 * Inline style vars for both crops: --pl --pt --pw --ph (phone), --dl --dt --dw --dh (desktop).
 * @param {{ x: number, y: number, w: number, h: number }} rect
 * @param {import("@/worlds/stories/b-shutter/plates.js").Crops} crops
 * @param {{ x: number, y: number, w: number, h: number }} [rectDesktop] when the desktop rect differs (export windows)
 * @returns {Record<string, string>}
 */
export function cropVars(rect, crops, rectDesktop = rect) {
  const p = rectInCrop(rect, crops.phone);
  const d = rectInCrop(rectDesktop, crops.desktop);
  return {
    "--pl": r(p.left),
    "--pt": r(p.top),
    "--pw": r(p.width),
    "--ph": r(p.height),
    "--dl": r(d.left),
    "--dt": r(d.top),
    "--dw": r(d.width),
    "--dh": r(d.height),
  };
}

/** The whole master square. */
export const MASTER = Object.freeze({ x: 0, y: 0, w: 1000, h: 1000 });

/**
 * The master window a real plate is exported from (ADR 0016): the crop,
 * extended down to the plate's authored extent (P6). Master-normalised.
 * @param {{ extent?: { y1: number } }} plate
 * @param {import("@/worlds/stories/b-shutter/plates.js").Crop} crop
 * @returns {import("@/worlds/stories/b-shutter/plates.js").Crop}
 */
export function exportWindow(plate, crop) {
  return { ...crop, y1: Math.max(crop.y1, plate.extent?.y1 ?? crop.y1) };
}

/**
 * The window as a master-unit rectangle (0–1000), for rectInCrop / cropVars.
 * @param {import("@/worlds/stories/b-shutter/plates.js").Crop} w
 * @returns {{ x: number, y: number, w: number, h: number }}
 */
export function windowRect(w) {
  return { x: w.x0 * 1000, y: w.y0 * 1000, w: (w.x1 - w.x0) * 1000, h: (w.y1 - w.y0) * 1000 };
}
