import { mkdtempSync, rmSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import sharp from "sharp";
import { afterAll, describe, expect, it } from "vitest";
import { barRect } from "@/scenes/engine/placement.js";
import { CROPS, K01, PLATES } from "@/worlds/stories/b-shutter/plates.js";
import { desktopPose, STATIONS } from "@/worlds/stories/b-shutter/stations.js";
import { contactSheet, plateImage, renderPanel, VIEWPORTS } from "../../scripts/lib/composite.mjs";
import { cropViewBox, hexToRgb, mixSrgb, plateSvg, toneColour } from "../../scripts/lib/plate-svg.mjs";
import { diffOutsideRect, masterRectPx, mergeInsideRect } from "../../scripts/lib/registration.mjs";

const TOKENS = { ground: "#e4e2dd", ink: "#111111", stone: "#6b6762", earth: "#8a3b1e" };
const tmp = mkdtempSync(join(tmpdir(), "fs-composite-"));
afterAll(() => rmSync(tmp, { recursive: true, force: true }));

/** @param {Buffer} png @param {number} x @param {number} y */
async function pixel(png, x, y) {
  const { data, info } = await sharp(png).removeAlpha().raw().toBuffer({ resolveWithObject: true });
  const i = (Math.round(y) * info.width + Math.round(x)) * info.channels;
  return [data[i], data[i + 1], data[i + 2]];
}

/**
 * A synthetic test shape, not a garment: an opaque flat rectangle with a
 * transparent margin, standing in for a cut-out's alpha.
 */
async function syntheticCutout(w = 200, h = 400, colour = { r: 40, g: 90, b: 160 }) {
  const shape = await sharp({ create: { width: w - 40, height: h - 20, channels: 4, background: { ...colour, alpha: 1 } } }).png().toBuffer();
  return sharp({ create: { width: w, height: h, channels: 4, background: { r: 0, g: 0, b: 0, alpha: 0 } } })
    .composite([{ input: shape, left: 20, top: 0 }])
    .png()
    .toBuffer();
}

describe("plate SVG (matches Plate.jsx)", () => {
  it("mixes tokens like color-mix(in srgb)", () => {
    expect(hexToRgb("#6b6762")).toEqual([107, 103, 98]);
    expect(mixSrgb("#000000", 25, "#ffffff")).toEqual([191, 191, 191]);
    expect(toneColour(TOKENS, "ink", undefined)).toBe("rgb(17,17,17)");
    expect(toneColour(TOKENS, "stone", 100)).toBe("rgb(107,103,98)");
    expect(() => hexToRgb("red")).toThrow();
  });

  it("uses the crop window as the viewBox, stretched", () => {
    expect(cropViewBox(CROPS.wall.phone)).toBe("310 77 380 760");
    const svg = plateSvg(PLATES.P3, CROPS.wall.phone, { width: 390, height: 780, tokens: TOKENS });
    expect(svg).toContain('viewBox="310 77 380 760"');
    expect(svg).toContain('preserveAspectRatio="none"');
    expect(svg).not.toMatch(/var\(--/);
  });

  it("keeps a shutter plate inside its clip and moves it by the raised share", () => {
    const svg = plateSvg(PLATES.P2, CROPS.street.phone, { width: 390, height: 780, tokens: TOKENS, raised: 0.5 });
    expect(svg).toContain('clip-path="url(#clip)"');
    expect(svg).toContain(`translate(0 ${-0.5 * K01.opening.h})`);
  });

  it("renders the placeholder plate at the viewport size", async () => {
    const png = await plateImage(STATIONS.door, VIEWPORTS.phone, TOKENS, undefined);
    const m = await sharp(png).metadata();
    expect([m.width, m.height]).toEqual([390, 780]);
  });

  it("crops a square master with the BIBLE window when one is supplied", async () => {
    // left half black, right half white: the wall phone crop (x 0.31–0.69) straddles the middle
    const size = 1000;
    const half = await sharp({ create: { width: 500, height: size, channels: 3, background: "#ffffff" } }).png().toBuffer();
    await sharp({ create: { width: size, height: size, channels: 3, background: "#000000" } })
      .composite([{ input: half, left: 500, top: 0 }])
      .png()
      .toFile(join(tmp, "P3.png"));
    const png = await plateImage(STATIONS.door, VIEWPORTS.phone, TOKENS, tmp);
    expect(await pixel(png, 20, 400)).toEqual([0, 0, 0]);
    expect(await pixel(png, 370, 400)).toEqual([255, 255, 255]);
  });
});

describe("bar placement (matches StationBar.jsx)", () => {
  it("door bar: 0.40 m on a 0.6 m-wide phone crop, lower edge on the rail", () => {
    const b = barRect(STATIONS.door, VIEWPORTS.phone);
    expect(b.w).toBeCloseTo(260);
    expect(b.y + b.h).toBeCloseTo(0.0564 * 780);
    expect(b.x + b.w / 2).toBeCloseTo(195);
  });
  it("desktop rail-a centres on the mean of its poses", () => {
    const b = barRect(STATIONS["rail-a"], VIEWPORTS.desktop);
    expect((b.x + b.w / 2) / 1440).toBeCloseTo(0.49);
    expect(b.y + b.h).toBeCloseTo(72);
  });
});

describe("composite panel", () => {
  it("hangs the cut-out untouched where the page hangs it, with the shadow right and below it", async () => {
    const cutout = await syntheticCutout();
    const spec = STATIONS.door;
    const withCut = await renderPanel({ spec, pose: desktopPose(spec, 0), viewport: VIEWPORTS.phone, tokens: TOKENS, cutout });
    const bare = await renderPanel({ spec, pose: desktopPose(spec, 0), viewport: VIEWPORTS.phone, tokens: TOKENS });
    const img = withCut.placement.image;
    expect(img.y).toBeCloseTo(0.0564 * 780);
    expect(img.h).toBeCloseTo(598 - 0.0564 * 780);
    // law 4: inside the garment the pixels are the cut-out's own colour
    expect(await pixel(withCut.png, img.x + img.w / 2, img.y + img.h / 2)).toEqual([40, 90, 160]);
    // shadow: right of the garment's opaque edge (light from the left), darker than the bare wall
    const opaqueRight = img.x + img.w * (180 / 200);
    const sx = opaqueRight + withCut.placement.shadow.dx / 2;
    const sy = img.y + img.h * 0.6;
    const lit = await pixel(bare.png, sx, sy);
    const shaded = await pixel(withCut.png, sx, sy);
    // flat ink at the station's opacity (28%) over the wall, not a black block
    const ink = hexToRgb(TOKENS.ink);
    const o = spec.shadow.opacity;
    shaded.forEach((v, c) => expect(Math.abs(v - (lit[c] * (1 - o) + ink[c] * o))).toBeLessThanOrEqual(2));
    // nothing changes left of the garment (no shadow falls left)
    expect(await pixel(withCut.png, img.x + 5, img.y + img.h * 0.6)).toEqual(await pixel(bare.png, img.x + 5, img.y + img.h * 0.6));
  });

  it("without a cut-out draws only the box outline, never a garment", async () => {
    const spec = STATIONS["rail-a"];
    const p = await renderPanel({ spec, pose: desktopPose(spec, 0), viewport: VIEWPORTS.desktop, tokens: TOKENS });
    const plate = await plateImage(spec, VIEWPORTS.desktop, TOKENS, undefined);
    const { box } = p.placement;
    // the middle of the box is plain plate
    expect(await pixel(p.png, box.x + box.w / 2, box.y + box.h / 2)).toEqual(await pixel(plate, box.x + box.w / 2, box.y + box.h / 2));
    expect(Math.round(box.x + box.w)).toBe(830);
  });

  it("clips a cut-out pushed past the frame edge instead of failing", async () => {
    const wide = await syntheticCutout(390, 380);
    const spec = STATIONS["rail-b"]; // phone x 0.44 shifts the image 23 px left
    const p = await renderPanel({ spec, pose: desktopPose(spec, 0), viewport: VIEWPORTS.phone, tokens: TOKENS, cutout: wide });
    expect(p.placement.image.x).toBeLessThan(0);
    expect((await sharp(p.png).metadata()).width).toBe(390);
  });

  it("lays panels out on a contact sheet", async () => {
    const spec = STATIONS.door;
    const a = await renderPanel({ spec, pose: desktopPose(spec, 0), viewport: VIEWPORTS.phone, tokens: TOKENS });
    const b = await renderPanel({ spec, pose: desktopPose(spec, 0), viewport: VIEWPORTS.desktop, tokens: TOKENS });
    const sheet = await contactSheet([[a, a], [b]], { tokens: TOKENS, rowHeight: [260, 150] });
    // row 0: 2 × 130 px wide + 3 gaps; row 1: 240 px + 2 gaps → width from row 0 (332) vs row 1 (288)
    expect(sheet.width).toBe(24 + 130 + 24 + 130 + 24);
    expect(sheet.height).toBe(24 + 260 + 28 + 24 + 150 + 28 + 24);
  });
});

describe("registered inpaint", () => {
  /** @param {number} w @param {number} h @param {number} v */
  const flat = (w, h, v) => ({ width: w, height: h, data: new Uint8Array(w * h * 4).fill(v) });

  it("keeps every pixel outside the rectangle from the base, uses the edit inside", () => {
    const base = flat(20, 20, 10);
    const edit = flat(20, 20, 200);
    const rect = { x: 5, y: 5, w: 10, h: 10 };
    expect(diffOutsideRect(base, edit, rect).changed).toBe(20 * 20 - 100);
    const out = mergeInsideRect(base, edit, rect, 2);
    expect(diffOutsideRect(base, out, rect)).toEqual({ changed: 0, maxDelta: 0 });
    expect(out.data[(10 * 20 + 10) * 4]).toBe(200); // centre: the edit
    const edge = out.data[(5 * 20 + 10) * 4]; // first row inside: feathered
    expect(edge).toBeGreaterThan(10);
    expect(edge).toBeLessThan(200);
  });

  it("refuses images of different sizes", () => {
    expect(() => mergeInsideRect(flat(4, 4, 0), flat(5, 4, 0), { x: 0, y: 0, w: 2, h: 2 })).toThrow(/size mismatch/);
  });

  it("maps master units to pixels of the square master", () => {
    expect(masterRectPx(K01.opening, 2048)).toEqual({ x: 748, y: 762, w: 552, h: 598 });
    expect(masterRectPx(K01.opening, 1000)).toEqual({ x: 365, y: 372, w: 270, h: 292 });
  });
});

describe("register-inpaint CLI", () => {
  it("writes a key identical to the base outside the opening", async () => {
    const { execFileSync } = await import("node:child_process");
    const size = 200;
    await sharp({ create: { width: size, height: size, channels: 3, background: "#808080" } }).png().toFile(join(tmp, "a.png"));
    await sharp({ create: { width: size, height: size, channels: 3, background: "#203040" } }).png().toFile(join(tmp, "b.png"));
    const out = execFileSync(process.execPath, ["scripts/register-inpaint.mjs", join(tmp, "a.png"), join(tmp, "b.png"), join(tmp, "k.png")], { encoding: "utf8" });
    expect(out).toContain("✓");
    expect(await pixel(await sharp(join(tmp, "k.png")).png().toBuffer(), 10, 10)).toEqual([128, 128, 128]);
    expect(await pixel(await sharp(join(tmp, "k.png")).png().toBuffer(), 100, 100)).toEqual([32, 48, 64]);
  });
});
