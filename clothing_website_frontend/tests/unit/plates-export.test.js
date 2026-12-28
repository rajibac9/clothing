import { execFileSync } from "node:child_process";
import { mkdirSync, mkdtempSync, readFileSync, rmSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import sharp from "sharp";
import { afterAll, describe, expect, it } from "vitest";
import { exportWindow, rectInCrop, windowRect } from "@/scenes/plates/crop.js";
import { CROPS, PLATE_CROP, PLATES } from "@/worlds/stories/b-shutter/plates.js";
import { exportPlate, hasApproval, plateBudget } from "../../scripts/lib/make-plates.mjs";
import { hsvSaturation, qaPlate, srgbToLab } from "../../scripts/lib/plate-qa.mjs";

const tmp = mkdtempSync(join(tmpdir(), "fs-plates-"));
afterAll(() => rmSync(tmp, { recursive: true, force: true }));

/** A flat synthetic master (not a generated still): one colour, optional height factor. */
const master = (/** @type {number} */ w, /** @type {[number, number, number]} */ [r, g, b], tall = 1) =>
  sharp({ create: { width: w, height: Math.round(w * tall), channels: 3, background: { r, g, b } } }).png().toBuffer();

/** @param {Buffer} buf */
const raw = async (buf) => {
  const { data, info } = await sharp(buf).ensureAlpha().raw().toBuffer({ resolveWithObject: true });
  return { width: info.width, height: info.height, channels: /** @type {4} */ (4), data };
};

describe("export window", () => {
  it("is the crop for ordinary plates and runs to the authored extent for P6", () => {
    expect(exportWindow(PLATES.P3, CROPS.wall.phone)).toEqual(CROPS.wall.phone);
    expect(exportWindow(PLATES.P6, CROPS.street.phone)).toEqual({ ...CROPS.street.phone, y1: 1.4 });
  });
  it("puts an ordinary export exactly on the frame, and P6 1.5 frames tall", () => {
    const p3 = rectInCrop(windowRect(exportWindow(PLATES.P3, CROPS.wall.phone)), CROPS.wall.phone);
    expect(p3.left).toBeCloseTo(0);
    expect(p3.top).toBeCloseTo(0);
    expect(p3.width).toBeCloseTo(100);
    expect(p3.height).toBeCloseTo(100);
    const p6 = rectInCrop(windowRect(exportWindow(PLATES.P6, CROPS.street.phone)), CROPS.street.phone);
    expect(p6.height).toBeCloseTo(150);
  });
  it("every plate names a crop", () => {
    for (const id of Object.keys(PLATES)) expect(PLATE_CROP).toHaveProperty(id);
  });
});

describe("make-plates", () => {
  it("exports phone 540×1080 and desktop 1600×1000 in AVIF + WebP with real byte counts", async () => {
    const { entry, files } = await exportPlate("P3", await master(512, [176, 171, 162]), { minWidth: 256 });
    expect([entry.phone.w, entry.phone.h]).toEqual([540, 1080]);
    expect([entry.desktop.w, entry.desktop.h]).toEqual([1600, 1000]);
    expect(files.map((f) => f.name).sort()).toEqual(["P3.desktop.avif", "P3.desktop.webp", "P3.phone.avif", "P3.phone.webp"]);
    const avif = files.find((f) => f.name === "P3.phone.avif");
    expect(entry.phone.bytes.avif).toBe(avif?.data.length);
    expect((await sharp(avif?.data).metadata()).format).toBe("heif");
    expect(entry.master.sha256).toMatch(/^[0-9a-f]{64}$/);
  });

  it("P6 keeps its extent: the phone export is 1.5 frames tall", async () => {
    const { entry } = await exportPlate("P6", await master(400, [120, 116, 110], 1.4), { minWidth: 256 });
    expect([entry.phone.w, entry.phone.h]).toEqual([540, 1620]);
    expect(entry.desktop.h).toBe(Math.round((1000 * (1.4 - 0.228)) / 0.5));
  });

  it("P2 is transparent outside the opening and opaque inside it", async () => {
    const { files } = await exportPlate("P2", await master(1000, [150, 150, 150]), { minWidth: 256 });
    const png = await sharp(files.find((f) => f.name === "P2.phone.webp")?.data).ensureAlpha().raw().toBuffer({ resolveWithObject: true });
    const a = (/** @type {number} */ x, /** @type {number} */ y) => png.data[(y * png.info.width + x) * 4 + 3];
    // phone crop x 0.30–0.70, y 0.20–1.00 → opening x 365–635, y 372–664 → px
    expect(a(10, 10)).toBe(0);
    expect(a(270, Math.round(((0.5 - 0.2) / 0.8) * 1080))).toBe(255);
  });

  it("refuses small or wrongly shaped masters", async () => {
    await expect(exportPlate("P3", await master(300, [170, 170, 170]))).rejects.toThrow(/needs ≥ 2048/);
    await expect(exportPlate("P6", await master(400, [170, 170, 170]), { minWidth: 256 })).rejects.toThrow(/expected 400×560/);
    await expect(exportPlate("PX", await master(400, [170, 170, 170]))).rejects.toThrow(/unknown plate/);
  });

  it("sums the T0 plates (P1 + P2 + P3) against the BIBLE estimate", () => {
    const f = (/** @type {number} */ b) => ({ w: 1, h: 1, avif: "", webp: "", bytes: { avif: b, webp: b } });
    const e = (/** @type {number} */ b) => ({ phone: f(b), desktop: f(b / 2), master: { width: 1, height: 1, sha256: "" } });
    const b = plateBudget({ P1: e(10240), P2: e(10240), P3: e(10240), P5: e(10240) });
    expect(b.t0).toEqual({ phone: 30, desktop: 15 });
    expect(b.walk.phone).toBe(40);
  });

  it("needs an approval row for the dressing before writing into public/", () => {
    const empty = "| Date | Archetype | Step (bible / keyframes / clips / plates) | Version(s) | Approved by | Notes |\n|---|---|---|---|---|---|\n";
    expect(hasApproval(empty, "concrete")).toBe(false);
    expect(hasApproval(`${empty}| 2027-01-10 | B | bible | rev 1.1 | founder | |\n`, "concrete")).toBe(false);
    expect(hasApproval(`${empty}| 2027-01-20 | B | keyframes | concrete v2 | founder | |\n`, "concrete")).toBe(true);
    expect(hasApproval(`${empty}| 2027-01-20 | B | keyframes | concrete v2 | founder | |\n`, "textile")).toBe(false);
  });

  it("CLI: writes exports + manifest to a temp folder and refuses public/ without approval", () => {
    const inDir = join(tmp, "masters");
    const outDir = join(tmp, "out");
    mkdirSync(inDir, { recursive: true });
    execFileSync(process.execPath, ["-e", `require("sharp")({create:{width:300,height:300,channels:3,background:"#b0aba2"}}).png().toFile(${JSON.stringify(join(inDir, "P3.png"))})`]);
    const log = execFileSync(process.execPath, ["scripts/make-plates.mjs", "--dressing=concrete", `--in=${inDir}`, `--out=${outDir}`, "--min=256", "--date=2026-12-20"], { encoding: "utf8" });
    expect(log).toContain("✓ P3");
    const m = JSON.parse(readFileSync(join(outDir, "manifest.json"), "utf8"));
    expect(m).toMatchObject({ story: "b-shutter", dressing: "concrete", version: 1, created: "2026-12-20" });
    expect(Object.keys(m.plates)).toEqual(["P3"]);
    expect(() =>
      execFileSync(process.execPath, ["scripts/make-plates.mjs", "--dressing=concrete", `--in=${inDir}`, "--min=256"], { encoding: "utf8", stdio: "pipe" }),
    ).toThrow(/APPROVALS/);
  });
});

describe("plate QA (BIBLE §5)", () => {
  it("converts sRGB to Lab", () => {
    expect(srgbToLab(255, 255, 255)[0]).toBeCloseTo(100, 1);
    expect(srgbToLab(0, 0, 0)[0]).toBeCloseTo(0, 1);
    expect(srgbToLab(119, 119, 119)[0]).toBeCloseTo(50, 0);
    expect(hsvSaturation(200, 100, 100)).toBeCloseTo(0.5);
  });

  it("passes a warm-neutral station wall at L* ≈ 70", async () => {
    const r = qaPlate(await raw(await master(64, [176, 171, 162])), { plateId: "P3" });
    expect(r.every((x) => x.pass)).toBe(true);
  });

  it("fails a cool wall, a dark wall and a saturated wall", async () => {
    const cool = qaPlate(await raw(await master(64, [160, 168, 180])), { plateId: "P4" });
    expect(cool.find((x) => x.check.startsWith("wall b*"))?.pass).toBe(false);
    const dark = qaPlate(await raw(await master(64, [90, 88, 84])), { plateId: "P4" });
    expect(dark.find((x) => x.check.startsWith("wall L*"))?.pass).toBe(false);
    const loud = qaPlate(await raw(await master(64, [200, 150, 110])), { plateId: "P4B" });
    expect(loud.find((x) => x.check.startsWith("saturation"))?.pass).toBe(false);
  });

  it("lets the sky be more saturated than an interior", async () => {
    const dusk = await raw(await master(64, [200, 170, 160])); // HSV S 20%
    expect(qaPlate(dusk, { plateId: "P5" })[0].pass).toBe(true);
    expect(qaPlate(dusk, { plateId: "P1" })[0].pass).toBe(false);
  });

  it("flags pure black over 1% of the frame unless it is the exempt shutter box", async () => {
    const W = 100;
    const blk = await sharp({ create: { width: 20, height: 10, channels: 3, background: "#000000" } }).png().toBuffer();
    const img = await raw(await sharp(await master(W, [176, 171, 162])).composite([{ input: blk, left: 40, top: 40 }]).png().toBuffer());
    expect(qaPlate(img, { plateId: "P1" }).find((x) => x.check.startsWith("pure"))?.pass).toBe(false);
    expect(qaPlate(img, { plateId: "P1", exempt: [{ x: 40, y: 40, w: 20, h: 10 }] }).find((x) => x.check.startsWith("pure"))?.pass).toBe(true);
  });

  it("ignores transparent pixels (layers like P2 and P6)", async () => {
    const layer = await sharp({ create: { width: 50, height: 50, channels: 4, background: { r: 0, g: 0, b: 0, alpha: 0 } } })
      .composite([{ input: await master(20, [150, 148, 144]), left: 15, top: 15 }])
      .png()
      .toBuffer();
    expect(qaPlate(await raw(layer), { plateId: "P2" }).every((x) => x.pass)).toBe(true);
  });

  it("plate-qa CLI reads a manifest and passes good exports", () => {
    const out = join(tmp, "out");
    const log = execFileSync(process.execPath, ["scripts/plate-qa.mjs", out], { encoding: "utf8" });
    expect(log).toContain("✓ plate QA: 1 plate(s)");
  });
});
