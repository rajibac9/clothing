// The hung cut-outs (ADR 0024): one frame, one hook position, a shadow each, a credit each.
import { existsSync, readFileSync, statSync } from "node:fs";
import sharp from "sharp";
import { describe, expect, it } from "vitest";

const credits = JSON.parse(readFileSync("public/assets/samples/CREDITS.json", "utf8"));
const rows = Object.entries(credits.files).filter(([k]) => k.startsWith("hang/"));

describe("hung cut-outs", () => {
  it("there are 33, three of them with a real back (ADR 0029)", () => {
    expect(rows).toHaveLength(33);
    expect(rows.filter(([, c]) => c.back)).toHaveLength(3);
  });

  it.each(rows)("%s: hook on the bar, clear edges, light files, credited", async (_, c) => {
    for (const f of [c.file, c.small, c.shadow, ...(c.back ? [c.back] : [])]) expect(existsSync(`public${f}`), f).toBe(true);
    expect([c.w, c.h]).toEqual([1200, 1500]);
    expect(statSync(`public${c.shadow}`).size).toBeLessThan(6_000);
    expect(c.author && c.licence && c.source).toBeTruthy();
    if (c.licence.startsWith("CC ")) expect(c.licenceUrl).toMatch(/^https:\/\/creativecommons\.org\//);
    if (c.back) expect(c.backPage, "the back is credited too").toMatch(/^https:/);
    for (const file of c.back ? [c.file, c.back] : [c.file]) await framed(file);
  });

  /** @param {string} file */
  async function framed(file) {
    expect(statSync(`public${file}`).size).toBeLessThan(260_000);
    const { data } = await sharp(`public${file}`).ensureAlpha().extractChannel(3).raw().toBuffer({ resolveWithObject: true });
    const solid = (/** @type {number} */ x, /** @type {number} */ y) => data[y * 1200 + x] > 128;
    const hook = Array.from({ length: 80 * 90 }, (_v, i) => solid(560 + (i % 80), 45 + Math.floor(i / 80))).filter(Boolean).length;
    expect(hook, "a hook over the bar").toBeGreaterThan(100);
    for (let y = 0; y < 1500; y += 10) expect(solid(0, y) || solid(1199, y), `edge at ${y}`).toBe(false);
    for (let x = 0; x < 1200; x += 10) expect(solid(x, 0) || solid(x, 1499), `edge at ${x}`).toBe(false);
  }
});
