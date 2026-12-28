/**
 * Cut-out checks on synthetic alpha shapes (a hook plus a body), built in
 * memory for the test only. They are geometry, never shown on the site and
 * never a garment (law 7).
 */

import { describe, expect, it } from "vitest";
import { measureCutout, shadowSigma, verdict } from "../../scripts/lib/cutout.mjs";

/**
 * A hanging shape: hook `hook` rows tall and 4 px wide at the top centre,
 * then a body `bodyW` × `bodyH`. `shade(x)` gives the grey level.
 * @param {{ w?: number, h?: number, pad?: number, hook: number, bodyW: number, bodyH: number,
 *           shade?: (x: number) => number }} o
 */
function shape({ w = 200, h = 300, pad = 0, hook, bodyW, bodyH, shade = () => 120 }) {
  const data = new Uint8ClampedArray(w * h * 4);
  const cx = Math.floor(w / 2);
  const put = (/** @type {number} */ x, /** @type {number} */ y) => {
    const i = (y * w + x) * 4;
    const g = shade(x);
    data.set([g, g, g, 255], i);
  };
  for (let y = pad; y < pad + hook; y++) for (let x = cx - 2; x < cx + 2; x++) put(x, y);
  for (let y = pad + hook; y < pad + hook + bodyH; y++) for (let x = cx - bodyW / 2; x < cx + bodyW / 2; x++) put(x, y);
  return { width: w, height: h, data };
}

describe("cut-out check", () => {
  it("finds the hook tip, hook share and aspect", () => {
    const m = measureCutout(shape({ hook: 20, bodyW: 140, bodyH: 230 }));
    if (m.empty) throw new Error("empty");
    expect(m.hookTip).toEqual({ x: 100, y: 0 }); // hook spans x 98–101
    expect(m.hookShare).toBeCloseTo(20 / 250, 3);
    expect(m.aspect).toBeCloseTo(140 / 250, 3);
    expect(m.fit).toBe("fits");
    expect(verdict(m).errors).toEqual([]);
  });

  it("rejects a hook taller than 12% of the height", () => {
    const m = measureCutout(shape({ hook: 40, bodyW: 140, bodyH: 200 }));
    expect(verdict(m).errors[0]).toMatch(/hook is 16\.7%/);
  });

  it("applies the wide-garment rule", () => {
    const tall = measureCutout(shape({ hook: 10, bodyW: 120, bodyH: 230 }));
    const bound = measureCutout(shape({ w: 300, hook: 10, bodyW: 180, bodyH: 230 }));
    const wide = measureCutout(shape({ w: 300, hook: 10, bodyW: 220, bodyH: 230 }));
    expect(!tall.empty && tall.fit).toBe("fits");
    expect(!bound.empty && bound.fit).toBe("height-bound");
    expect(verdict(bound).warnings.join()).toMatch(/height-bound/);
    expect(!wide.empty && wide.fit).toBe("off-station");
    expect(verdict(wide).errors.join()).toMatch(/off stations/);
  });

  it("guesses the light side from which half is brighter", () => {
    const left = measureCutout(shape({ hook: 10, bodyW: 140, bodyH: 230, shade: (x) => 220 - x }));
    const right = measureCutout(shape({ hook: 10, bodyW: 140, bodyH: 230, shade: (x) => 20 + x }));
    const flat = measureCutout(shape({ hook: 10, bodyW: 140, bodyH: 230 }));
    expect(!left.empty && left.lightSide).toBe("left");
    expect(!right.empty && right.lightSide).toBe("right");
    expect(verdict(right).warnings.join()).toMatch(/lit from the right/);
    expect(!flat.empty && flat.lightSide).toBeNull();
  });

  it("asks to trim empty rows above the hook", () => {
    const m = measureCutout(shape({ pad: 12, hook: 10, bodyW: 140, bodyH: 230 }));
    expect(!m.empty && m.trimTop).toBe(12);
    expect(verdict(m).warnings.join()).toMatch(/trim 12px/);
  });

  it("an image with no alpha is not a cut-out", () => {
    const m = measureCutout({ width: 4, height: 4, data: new Uint8ClampedArray(64) });
    expect(m.empty).toBe(true);
    expect(verdict(m).errors).toHaveLength(1);
  });

  it("shadow blur scales with softness and height", () => {
    expect(shadowSigma(0.6, 2000)).toBe(12);
    expect(shadowSigma(0, 2000)).toBe(0.3);
  });
});
