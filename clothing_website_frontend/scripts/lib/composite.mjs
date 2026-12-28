/**
 * Composite preview panels (M4 prep, ADR 0014): a station plate at a
 * viewport, the bar, the dock area, and (when given) a real cut-out hung
 * where the page hangs it (src/scenes/engine/placement.js) with its wall
 * shadow derived from the light (src/scenes/engine/shadow.js) and blurred
 * like scripts/bake-shadow.mjs.
 *
 * Rules carried from the law:
 * - the cut-out is only resized, never tinted, filtered or overlaid (law 4);
 *   the shadow goes underneath it;
 * - without a cut-out the garment box is drawn as an outline. This tool never
 *   invents a garment (law 7);
 * - plates are the placeholders until approved stills exist; `platesDir`
 *   takes square masters named `<plateId>.(png|webp|avif)` and crops them
 *   with the BIBLE §2 window, the same as the page.
 */

import { existsSync } from "node:fs";
import { join } from "node:path";
import sharp from "sharp";
import { barRect, stationBox } from "../../src/scenes/engine/placement.js";
import { CROPS, PLATES } from "../../src/worlds/stories/b-shutter/plates.js";
import { shadowSigma } from "./cutout.mjs";
import { hexToRgb, mixSrgb, plateSvg, rgb } from "./plate-svg.mjs";

/** @typedef {import("./plate-svg.mjs").Tokens} Tokens */
/** @typedef {import("../../src/worlds/stories/b-shutter/stations.js").StationSpec} StationSpec */

export const VIEWPORTS = Object.freeze({
  phone: { width: 390, height: 780 },
  desktop: { width: 1440, height: 900 },
});

/** Nominal desktop dock height for the preview (the real one is content-driven). */
const DESKTOP_DOCK_H = 440;

const esc = (/** @type {string} */ s) => s.replace(/[<>&"]/g, (c) => `&#${c.charCodeAt(0)};`);

/**
 * The plate behind a station, W×H PNG.
 * @param {StationSpec} spec
 * @param {{ width: number, height: number }} vp
 * @param {Tokens} tokens
 * @param {string | undefined} platesDir
 * @returns {Promise<Buffer>}
 */
export async function plateImage(spec, vp, tokens, platesDir) {
  const plate = PLATES[spec.plate];
  const crop = CROPS[spec.crop][vp.width >= 1024 ? "desktop" : "phone"];
  const master = platesDir
    ? ["png", "webp", "avif"].map((ext) => join(platesDir, `${plate.id}.${ext}`)).find((f) => existsSync(f))
    : undefined;
  if (master) {
    const { width = 0, height = 0 } = await sharp(master).metadata();
    if (width !== height) throw new Error(`${master}: plates are square masters (got ${width}×${height})`);
    const left = Math.round(crop.x0 * width);
    const top = Math.round(crop.y0 * height);
    return sharp(master)
      .extract({ left, top, width: Math.round(crop.x1 * width) - left, height: Math.round(crop.y1 * height) - top })
      .resize(vp.width, vp.height, { fit: "fill", kernel: "lanczos3" })
      .png()
      .toBuffer();
  }
  return sharp(Buffer.from(plateSvg(plate, crop, { ...vp, tokens }))).png().toBuffer();
}

/**
 * Crop an overlay to the canvas so sharp can composite it at any offset.
 * @param {Buffer} buf PNG/raw-encoded image
 * @param {number} left
 * @param {number} top
 * @param {{ width: number, height: number }} canvas
 * @returns {Promise<{ input: Buffer, left: number, top: number } | null>}
 */
async function clipped(buf, left, top, canvas) {
  const { width = 0, height = 0 } = await sharp(buf).metadata();
  const x0 = Math.max(0, -left);
  const y0 = Math.max(0, -top);
  const x1 = Math.min(width, canvas.width - left);
  const y1 = Math.min(height, canvas.height - top);
  if (x1 <= x0 || y1 <= y0) return null;
  const input = await sharp(buf).extract({ left: x0, top: y0, width: x1 - x0, height: y1 - y0 }).png().toBuffer();
  return { input, left: left + x0, top: top + y0 };
}

/**
 * One preview panel.
 * @param {{ spec: StationSpec, pose: { x: number, railY: number }, viewport: { width: number, height: number },
 *           tokens: Tokens, cutout?: Buffer | string, platesDir?: string, label?: string }} o
 * @returns {Promise<{ png: Buffer, width: number, height: number, label: string, placement: ReturnType<typeof stationBox> }>}
 */
export async function renderPanel({ spec, pose, viewport, tokens, cutout, platesDir, label }) {
  const vp = viewport;
  const ink = rgb(hexToRgb(tokens.ink));
  const veil = rgb(hexToRgb(tokens.ground));
  const garment = cutout ? sharp(cutout).ensureAlpha() : null;
  const meta = garment ? await garment.metadata() : null;
  const aspect = meta?.width && meta?.height ? meta.width / meta.height : null;
  const place = stationBox(spec, pose, vp, { aspect });
  const bar = barRect(spec, vp);

  /** @type {import("sharp").OverlayOptions[]} */
  const layers = [];
  layers.push({
    input: Buffer.from(
      `<svg xmlns="http://www.w3.org/2000/svg" width="${vp.width}" height="${vp.height}">` +
        `<rect x="${bar.x}" y="${bar.y}" width="${bar.w}" height="${bar.h}" fill="${rgb(mixSrgb(tokens.ink, 72, tokens.stone))}"/></svg>`,
    ),
    left: 0,
    top: 0,
  });

  if (garment) {
    const w = Math.max(1, Math.round(place.image.w));
    const h = Math.max(1, Math.round(place.image.h));
    const sized = await garment.resize(w, h, { fit: "fill", kernel: "lanczos3" }).png().toBuffer();
    const alpha = await sharp(sized).extractChannel("alpha").blur(shadowSigma(spec.shadow.softness, h)).raw().toBuffer();
    const [r, g, b] = hexToRgb(tokens.ink);
    // flat ink, coverage = blurred alpha × the station's opacity (the page's mask on an ink layer)
    const rgba = Buffer.alloc(w * h * 4);
    for (let i = 0; i < w * h; i++) {
      rgba[i * 4] = r;
      rgba[i * 4 + 1] = g;
      rgba[i * 4 + 2] = b;
      rgba[i * 4 + 3] = Math.round(alpha[i] * spec.shadow.opacity);
    }
    const shadow = await sharp(rgba, { raw: { width: w, height: h, channels: 4 } }).png().toBuffer();
    const x = Math.round(place.image.x);
    const y = Math.round(place.image.y);
    const s = await clipped(shadow, x + Math.round(place.shadow.dx), y + Math.round(place.shadow.dy), vp);
    if (s) layers.push(s);
    const gm = await clipped(sized, x, y, vp);
    if (gm) layers.push(gm);
  } else {
    const { x, y, w, h } = place.box;
    layers.push({
      input: Buffer.from(
        `<svg xmlns="http://www.w3.org/2000/svg" width="${vp.width}" height="${vp.height}">` +
          `<rect x="${x + 0.5}" y="${y + 0.5}" width="${w - 1}" height="${h - 1}" fill="none" stroke="${ink}" stroke-opacity="0.6" stroke-dasharray="6 6"/>` +
          `<text x="${x + 8}" y="${y + 22}" font-family="sans-serif" font-size="13" fill="${ink}">garment box (no cut-out given)</text></svg>`,
      ),
      left: 0,
      top: 0,
    });
  }

  const d = place.dock;
  const dock =
    place.mode === "phone"
      ? `<rect x="${d.x}" y="${d.y}" width="${d.w}" height="${d.h}" fill="${veil}" fill-opacity="0.92"/>`
      : `<rect x="${d.x + 0.5}" y="0.5" width="${d.w - 1}" height="${vp.height - 1}" fill="none" stroke="${ink}" stroke-opacity="0.35" stroke-dasharray="4 6"/>` +
        `<rect x="${d.x}" y="${(vp.height - DESKTOP_DOCK_H) / 2}" width="${d.w}" height="${DESKTOP_DOCK_H}" fill="${veil}" fill-opacity="0.92"/>`;
  const dockY = place.mode === "phone" ? d.y : (vp.height - DESKTOP_DOCK_H) / 2;
  layers.push({
    input: Buffer.from(
      `<svg xmlns="http://www.w3.org/2000/svg" width="${vp.width}" height="${vp.height}">${dock}` +
        `<text x="${d.x + 12}" y="${dockY + 24}" font-family="sans-serif" font-size="13" fill="${ink}">dock${place.mode === "desktop" ? " (nominal height)" : ""}</text></svg>`,
    ),
    left: 0,
    top: 0,
  });

  const png = await sharp(await plateImage(spec, vp, tokens, platesDir)).composite(layers).png().toBuffer();
  return { png, width: vp.width, height: vp.height, label: label ?? `${spec.id} · ${vp.width}×${vp.height}`, placement: place };
}

/**
 * Lay panels out in rows on the world's ground, each scaled to `rowHeight`
 * of its row, labelled underneath.
 * @param {{ png: Buffer, width: number, height: number, label: string }[][]} rows
 * @param {{ tokens: Tokens, rowHeight?: number[], gap?: number }} o
 * @returns {Promise<{ png: Buffer, width: number, height: number }>}
 */
export async function contactSheet(rows, { tokens, rowHeight = [], gap = 24 }) {
  const LABEL = 28;
  /** @type {import("sharp").OverlayOptions[]} */
  const layers = [];
  let y = gap;
  let sheetW = 0;
  for (const [ri, row] of rows.entries()) {
    const rh = rowHeight[ri] ?? Math.max(...row.map((p) => p.height));
    let x = gap;
    for (const p of row) {
      const w = Math.round((p.width * rh) / p.height);
      layers.push({ input: await sharp(p.png).resize(w, rh).png().toBuffer(), left: x, top: y });
      layers.push({
        input: Buffer.from(
          `<svg xmlns="http://www.w3.org/2000/svg" width="${w}" height="${LABEL}"><text x="0" y="19" font-family="sans-serif" font-size="14" fill="${rgb(hexToRgb(tokens.ink))}">${esc(p.label)}</text></svg>`,
        ),
        left: x,
        top: y + rh + 4,
      });
      x += w + gap;
    }
    sheetW = Math.max(sheetW, x);
    y += rh + LABEL + gap;
  }
  const [r, g, b] = hexToRgb(tokens.ground);
  const png = await sharp({ create: { width: sheetW, height: y, channels: 3, background: { r, g, b } } })
    .composite(layers)
    .png()
    .toBuffer();
  return { png, width: sheetW, height: y };
}
