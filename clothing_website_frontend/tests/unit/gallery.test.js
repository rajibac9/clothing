// Scenario A "Gallery" demo (ADR 0019): the camera walk and the print pin.
import { describe, expect, it } from "vitest";
import {
  archWindow,
  bayX,
  facingLimit,
  frameAspects,
  hangs,
  holdMid,
  holdStart,
  holdView,
  isPhone,
  PHONE_PRINT,
  phonePrint,
  PRINT_Z,
  printW,
  ROOM,
  sample,
  SEG,
  units,
} from "@/scenes/gallery/path.js";
import { applyQuad, boxToQuad, pinTransform } from "@/scenes/gallery/pin.js";

const PHONE = { w: 390, h: 780 };
const DESK = { w: 1440, h: 900 };
const TAN = Math.tan(((ROOM.fov / 2) * Math.PI) / 180);

/**
 * Project a world point for a square-on camera (no three.js needed).
 * @param {[number, number, number]} p
 * @param {{ pos: number[], target: number[] }} view
 * @param {{ w: number, h: number }} v
 */
function project(p, view, v) {
  const d = view.pos[2] - p[2];
  const x = (p[0] - view.pos[0]) / (d * TAN * (v.w / v.h));
  const y = (p[1] - view.pos[1]) / (d * TAN);
  return [((x + 1) / 2) * v.w, ((1 - y) / 2) * v.h];
}

describe("gallery walk length", () => {
  it("adds hero, holds, transits and outro", () => {
    expect(units(0)).toBe(0);
    expect(units(1)).toBeCloseTo(SEG.hero + SEG.hold + SEG.outro);
    expect(units(7)).toBeCloseTo(SEG.hero + 7 * SEG.hold + 6 * SEG.transit + SEG.outro);
    expect(holdStart(0)).toBe(SEG.hero);
    expect(holdMid(2) - holdMid(1)).toBeCloseTo(SEG.hold + SEG.transit);
  });
});

describe("hold framing", () => {
  it("phone: the print is 70% of 780 (≥ 546 px) and ends above the 182 px dock", () => {
    expect(isPhone(PHONE)).toBe(true);
    const view = holdView(0, 2 / 3, PHONE);
    const top = project([bayX(0), ROOM.printBottom + ROOM.printH, PRINT_Z], view, PHONE);
    const bottom = project([bayX(0), ROOM.printBottom, PRINT_Z], view, PHONE);
    expect(bottom[1] - top[1]).toBeGreaterThanOrEqual(546 - 0.5);
    expect(bottom[1]).toBeLessThanOrEqual(PHONE.h - 182);
    expect(top[0]).toBeCloseTo(PHONE.w / 2, 3);
  });

  // every photo shape on the fixture walls, plus the edges of DESIGN_SYSTEM §4's wide rule
  it.each([0.5578, 0.6281, 2 / 3, 0.67, 0.7273, 0.75, 0.7609, 0.7766, 0.8])(
    "phone: a %f photo prints ≥ 546 px on 390×780, on screen, cropped ≤ 6% a side",
    (aspect) => {
      const pp = phonePrint(aspect);
      const view = holdView(0, aspect, PHONE);
      const half = printW(pp.aspect) / 2; // the frame in its phone shape
      const tl = project([bayX(0) - half, ROOM.printBottom + ROOM.printH, PRINT_Z], view, PHONE);
      const br = project([bayX(0) + half, ROOM.printBottom, PRINT_Z], view, PHONE);
      expect(br[1] - tl[1]).toBeGreaterThanOrEqual(546 - 0.5);
      expect(br[1]).toBeLessThanOrEqual(PHONE.h - 182);
      expect(tl[0]).toBeGreaterThanOrEqual(-0.5);
      expect(br[0]).toBeLessThanOrEqual(PHONE.w + 0.5);
      expect(pp.aspect).toBeLessThanOrEqual(aspect);
      expect(1 - pp.aspect / aspect).toBeLessThanOrEqual(2 * PHONE_PRINT.maxBleed + 1e-9); // total crop, both sides
    },
  );

  it("phone shape: narrow photos print whole with a margin; only wide ones crop or go full width", () => {
    expect(phonePrint(2 / 3)).toEqual({ aspect: 2 / 3, widthCap: 0.94 });
    expect(phonePrint(0.75)).toEqual({ aspect: PHONE_PRINT.fitAspect, widthCap: 0.94 });
    expect(phonePrint(0.8).widthCap).toBe(1);
    expect(phonePrint(0.8).aspect).toBeCloseTo(0.704, 6);
    expect(frameAspects([0.5, 0.8], false)).toEqual([0.5, 0.8]);
    expect(frameAspects([0.5, 0.8], true)[1]).toBeCloseTo(0.704, 6);
  });

  it("photos wider than 0.80 don't hang in the Gallery", () => {
    expect(hangs(0.8)).toBe(true);
    expect(hangs(0.80004)).toBe(true); // rounding slack
    expect(hangs(0.81)).toBe(false);
    expect(hangs(1)).toBe(false);
  });

  it("desktop: the print sits right of the label column", () => {
    expect(isPhone(DESK)).toBe(false);
    const view = holdView(3, 2 / 3, DESK);
    const left = project([bayX(3) - printW(2 / 3) / 2, ROOM.printBottom, PRINT_Z], view, DESK);
    expect(left[0]).toBeGreaterThan(0.4 * DESK.w); // label: gutter … ~0.33 w
  });

  it("neighbouring prints are off screen while a bay is held", () => {
    for (const v of [PHONE, DESK]) {
      const view = holdView(2, 2 / 3, v);
      const prevRight = project([bayX(1) + printW(2 / 3) / 2, ROOM.printBottom, PRINT_Z], view, v);
      const nextLeft = project([bayX(3) - printW(2 / 3) / 2, ROOM.printBottom, PRINT_Z], view, v);
      expect(prevRight[0]).toBeLessThan(0);
      expect(nextLeft[0]).toBeGreaterThan(v.w);
    }
  });
});

describe("sample", () => {
  const aspects = [2 / 3, 0.8, 2 / 3, 2 / 3];

  it("shows a label only while its bay is held", () => {
    expect(sample(0, { aspects, view: DESK }).active).toBe(-1);
    expect(sample(holdMid(1), { aspects, view: DESK }).active).toBe(1);
    const mid = holdStart(1) + SEG.hold + SEG.transit / 2;
    expect(sample(mid, { aspects, view: DESK }).active).toBe(-1);
    expect(sample(units(4), { aspects, view: DESK }).active).toBe(-1);
  });

  it("frames the bay exactly at its snap point", () => {
    const st = sample(holdMid(2), { aspects, view: PHONE });
    expect(st.view).toEqual(holdView(2, aspects[2], PHONE));
  });

  it("the opening type is gone before the window widens toward it", () => {
    for (let s = 0; s <= SEG.hero; s += 0.05) {
      const st = sample(s, { aspects, view: DESK });
      const win = archWindow(DESK, st.open, st.close);
      // the type lives in the left 46vw; while it is visible the room stays right of it
      if (st.hero > 0) expect(win.l).toBeGreaterThan(0.46 * DESK.w);
    }
    expect(sample(SEG.hero, { aspects, view: DESK }).open).toBe(1);
  });

  it("the closing line shows only once the room has closed into its arch", () => {
    const end = sample(units(4), { aspects, view: DESK });
    expect(end.close).toBe(1);
    expect(end.outro).toBe(1);
    const win = archWindow(DESK, end.open, end.close);
    expect(win.b).toBeGreaterThan(0.25 * DESK.h); // room above, line below on paper
    expect(win.round).toBeCloseTo((DESK.w - win.l - win.r) / 2);
  });

  it("reduced motion cuts instead of travelling", () => {
    const a = sample(holdStart(1) + SEG.hold + 0.2, { aspects, view: DESK, reduced: true });
    const b = sample(holdStart(1) + SEG.hold + 0.8, { aspects, view: DESK, reduced: true });
    expect(a.view).toEqual(holdView(1, aspects[1], DESK));
    expect(b.view).toEqual(holdView(2, aspects[2], DESK));
    for (const s of [0.1, 0.4, 0.7]) expect([0, 1]).toContain(sample(s, { aspects, view: DESK, reduced: true }).open);
  });
});

describe("facing limit", () => {
  it("wider prints hide sooner (less room inside the niche)", () => {
    expect(facingLimit(0.8)).toBeGreaterThan(facingLimit(2 / 3));
    expect(facingLimit(2 / 3)).toBeGreaterThan(0);
    expect(facingLimit(2 / 3)).toBeLessThan(1);
  });
});

describe("pin", () => {
  it("maps the box corners onto the quad", () => {
    /** @type {[number, number][]} */
    const quad = [
      [100, 50],
      [420, 80],
      [90, 610],
      [430, 560],
    ];
    const m = boxToQuad(600, 900, quad);
    const corners = /** @type {[number, number][]} */ ([
      [0, 0],
      [600, 0],
      [0, 900],
      [600, 900],
    ]);
    corners.forEach((c, i) => {
      const [x, y] = applyQuad(m, c);
      expect(x).toBeCloseTo(quad[i][0], 6);
      expect(y).toBeCloseTo(quad[i][1], 6);
    });
  });

  it("a plain scale + move is an affine matrix3d", () => {
    const t = pinTransform(100, 200, [
      [10, 20],
      [60, 20],
      [10, 120],
      [60, 120],
    ]);
    expect(t).toBe("matrix3d(0.5,0,0,0,0,0.5,0,0,0,0,1,0,10,20,0,1)");
  });
});
