// The shoe wheel's maths (ADR 0031): the reference video's own picture, as numbers.
import { describe, expect, it } from "vitest";
import { CENTRE, RADIUS, RIDGES, ridges, stand } from "@/scenes/orbit/arc.js";

describe("the circle", () => {
  it("the shoe in focus is where everything is measured from, full size and level", () => {
    expect(stand(0)).toEqual({ x: 0, y: 0, s: 1, lean: 0, z: 100 });
  });

  it("every shoe is on it", () => {
    for (let o = -3; o <= 3; o += 0.25) {
      const p = stand(o);
      expect(Math.hypot(p.x - CENTRE.x, p.y - CENTRE.y)).toBeCloseTo(RADIUS, 0);
    }
  });

  // measured on the video's 1440 × 916 picture, the shoe in focus at (688, 353)
  it.each([[1, 478, 587, -12], [2, 352, 863, -22], [-1, 963, 246, 11], [-2, 1265, 248, 20]])("step %i stands where the video has it", (o, x, y, lean) => {
    const p = stand(o);
    expect(Math.abs(688 + p.x - x)).toBeLessThan(40);
    expect(Math.abs(353 + p.y - y)).toBeLessThan(40);
    expect(Math.abs(p.lean - lean)).toBeLessThan(3);
  });

  it("they get smaller away from the focus, the nearest is on top, and the size never jumps", () => {
    const s = [0, 1, 2, 3].map((o) => stand(o).s);
    expect(s).toEqual([1, 0.64, 0.3, 0.08]);
    for (let o = 0; o < 4; o += 0.01) {
      expect(Math.abs(stand(o).s - stand(o + 0.01).s)).toBeLessThan(0.01);
      expect(stand(o).s).toBe(stand(-o).s);
    }
    expect(stand(4).s).toBe(0);
  });
});

describe("the ridged wheel", () => {
  it("shows half a drum: wide ridges in the middle, thin at the ends, in order", () => {
    const r = ridges(0.3);
    expect(r).toHaveLength(RIDGES);
    for (let i = 1; i < r.length; i++) expect(r[i].x).toBeGreaterThan(r[i - 1].x);
    expect(Math.max(...r.map((q) => q.w))).toBeGreaterThan(0.98);
    expect(r[0].w).toBeLessThan(0.2);
  });

  it("goes on for ever, either way", () => {
    for (const t of [-500.2, -1, 0, 7, 1234.5]) for (const q of ridges(t)) expect(Math.abs(q.x)).toBeLessThanOrEqual(1);
  });
});
