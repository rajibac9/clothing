/**
 * Station placement in pixels: the same maths as Station.module.css, as a
 * pure function, so the composite preview (scripts/composite-preview.mjs)
 * and the tests put a garment exactly where the page does.
 *
 * Phone (inside the walk): the garment box runs from railY·H down to the
 * dock (182 px at 390×780), full width, the image shifted by (x − 0.5)·W.
 * Desktop (≥ 64rem, BIBLE §3 rev 1.1): the dock is one gutter from the far
 * edge; the box is centred at x·W, never wider than maxW, never under the
 * dock, never off the open edge; height min(maxH, 0.8·H) from railY·H.
 * The image is `object-fit: contain`, pinned centre-top in its box.
 *
 * Keep in step with src/sections/Station.module.css (tests pin both).
 */

import { shadowOffsetViewport } from "./shadow.js";

/** Desktop layout starts at 64rem. */
export const DESKTOP_MIN_W = 1024;
/** Phone dock height at the 390×780 contract (BIBLE §3). */
export const PHONE_DOCK_H = 182;

const clamp = (/** @type {number} */ lo, /** @type {number} */ v, /** @type {number} */ hi) => Math.min(Math.max(v, lo), hi);

/** `--gutter: clamp(1rem, 3.2vw, 3.75rem)` in px. @param {number} w */
export const gutterPx = (w) => clamp(16, 0.032 * w, 60);
/** `--dock-w: clamp(18rem, 26vw, 24rem)` in px. @param {number} w */
export const dockWidthPx = (w) => clamp(288, 0.26 * w, 384);

/** @typedef {{ x: number, y: number, w: number, h: number }} Rect */

/** Bar / pipe thickness on the wall, metres (same as StationBar.jsx). */
export const BAR_THICK_M = 0.025;

/**
 * The placeholder bar or rail in pixels, as StationBar.jsx + walk.module.css
 * draw it: true width from the crop's metres per viewport, lower edge on
 * railY; desktop centres it on the mean of the poses.
 * @param {import("../../worlds/stories/b-shutter/stations.js").StationSpec} spec
 * @param {{ width: number, height: number }} viewport
 * @returns {Rect}
 */
export function barRect(spec, viewport) {
  const { width: W, height: H } = viewport;
  const desktop = W >= DESKTOP_MIN_W;
  const span = spec.world[desktop ? "desktop" : "phone"];
  const poses = spec.anchor.desktop;
  const cx = desktop ? poses.reduce((s, p) => s + p.x, 0) / poses.length : spec.anchor.phone.x;
  const railY = desktop ? poses[0].railY : spec.anchor.phone.railY;
  const w = (spec.bar.width_m / span.spanX_m) * W;
  const h = (BAR_THICK_M / span.spanY_m) * H;
  return { x: cx * W - w / 2, y: railY * H - h, w, h };
}

/**
 * Where the cut-out lands inside its box: contain, centre-top.
 * @param {Rect} box
 * @param {number | null | undefined} aspect width / height of the cut-out; unknown → fills the box
 * @returns {Rect}
 */
export function containTop(box, aspect) {
  if (!aspect || aspect <= 0) return { ...box };
  const w = Math.min(box.w, box.h * aspect);
  const h = w / aspect;
  return { x: box.x + (box.w - w) / 2, y: box.y, w, h };
}

/**
 * Pixel placement of one station pose on a viewport.
 * @param {import("../../worlds/stories/b-shutter/stations.js").StationSpec} spec
 * @param {{ x: number, railY: number }} pose desktop pose (ignored on phone, which uses spec.anchor.phone)
 * @param {{ width: number, height: number }} viewport
 * @param {{ aspect?: number | null, dockH?: number }} [opts]
 * @returns {{ mode: "phone" | "desktop", box: Rect, image: Rect, dock: Rect,
 *             shadow: { dx: number, dy: number }, mirror: boolean }}
 */
export function stationBox(spec, pose, viewport, opts = {}) {
  const { width: W, height: H } = viewport;
  if (W < DESKTOP_MIN_W) {
    const dockH = opts.dockH ?? PHONE_DOCK_H;
    const top = spec.anchor.phone.railY * H;
    const dx = (spec.anchor.phone.x - 0.5) * W;
    const box = { x: 0, y: top, w: W, h: H - dockH - top };
    const image = containTop(box, opts.aspect);
    const s = shadowOffsetViewport(spec, "phone");
    return {
      mode: "phone",
      box,
      image: { ...image, x: image.x + dx },
      dock: { x: 0, y: H - dockH, w: W, h: dockH },
      shadow: { dx: s.x * W, dy: s.y * H },
      mirror: false,
    };
  }
  const g = gutterPx(W);
  const dockW = dockWidthPx(W);
  const cx = pose.x * W;
  const mirror = pose.x > 0.5;
  const openHalf = mirror ? (1 - pose.x) * W - g : cx - g;
  const dockHalf = mirror ? cx - dockW - 2 * g : W - g - dockW - cx - g;
  const w = Math.max(0, Math.min(spec.garment.desktop.maxW, 2 * dockHalf, 2 * openHalf));
  const h = Math.min(spec.garment.desktop.maxH, 0.8 * H);
  const box = { x: cx - w / 2, y: pose.railY * H, w, h };
  const s = shadowOffsetViewport(spec, "desktop");
  return {
    mode: "desktop",
    box,
    image: containTop(box, opts.aspect),
    // the dock's height is content-driven; the rect marks its column, full height
    dock: { x: mirror ? g : W - g - dockW, y: 0, w: dockW, h: H },
    shadow: { dx: s.x * W, dy: s.y * H },
    mirror,
  };
}
