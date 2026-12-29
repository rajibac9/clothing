// The closet a Rack store opens with (ADR 0041): what hangs in it, where, and how large the name can be.
import { describe, expect, it } from "vitest";
import { widthOf } from "@/lib/letters.js";
import { ASIDE, DOOR, hangAt, HANGING, lattice, placeOf, PULL, row, SHELL } from "@/scenes/closet/plan.js";
import { closetPieces } from "@/sections/rack/Closet.jsx";

/** @param {string} name @param {number} n @param {object} [more] @returns {any} */
const kind = (name, n, more) => ({ id: name, name, pieces: Array.from({ length: n }, (_, i) => ({ slug: `${name}-${i}`, cutout: { url: "x" } })), unhung: [], ...more });

describe("what hangs in it", () => {
  it("is one of each kind first, then more of the fullest, never more than fit", () => {
    expect(closetPieces([kind("a", 1), kind("b", 3), kind("c", 2)]).map((x) => x.piece.slug)).toEqual(["a-0", "b-0", "c-0", "b-1", "c-1", "b-2"]);
    expect(closetPieces("abcdefghij".split("").map((c) => kind(c, 4)))).toHaveLength(HANGING);
  });

  it("leaves out what stands and what has no cut-out photo, and is no closet with under three", () => {
    const flat = kind("d", 2);
    flat.pieces[0].cutout = null;
    expect(closetPieces([flat, kind("e", 2), kind("shoes", 7, { stands: true })]).map((x) => x.piece.slug)).toEqual(["d-1", "e-0", "e-1"]);
    expect(closetPieces([kind("a", 2), kind("shoes", 7, { stands: true })])).toEqual([]);
  });
});

describe("where it hangs", () => {
  it("the bar has no end", () => {
    expect(placeOf(0, 0, 7)).toBe(0);
    expect(placeOf(6, 0, 7)).toBe(-1);
    expect(placeOf(0, 6, 7)).toBe(1);
    expect(placeOf(2, 9, 7)).toBe(0);
  });

  it("the one you hold comes forward, square to you; the rest stay inside, turned aside", () => {
    expect(hangAt(0, 7)).toMatchObject({ x: 0, z: SHELL.rodAt + PULL, alpha: 1 });
    for (const d of [-3, -2, -1, 1, 2, 3]) {
      const at = hangAt(d, 7);
      expect(Math.abs(at.x)).toBeLessThan(SHELL.w / 2);
      expect(at.z).toBeCloseTo(SHELL.rodAt);
      expect(Math.abs(at.turn)).toBe(ASIDE);
      expect(at.alpha).toBe(1);
    }
  });

  it("moves without jumps, and is out of sight when it goes round the end", () => {
    for (const n of [3, 5, 6, 7]) {
      expect(hangAt(n / 2, n).alpha).toBe(0);
      for (let d = -n / 2; d < n / 2; d += 0.01) expect(Math.abs(hangAt(d + 0.01, n).x - hangAt(d, n).x)).toBeLessThan(0.02);
    }
  });

  it("a row stands about the middle", () => {
    expect(row(3, 0.5)).toEqual([-0.5, 0, 0.5]);
    expect(row(0, 0.5)).toEqual([]);
  });
});

it("the lattice stays inside its door and leans both ways alike", () => {
  const w = DOOR.w - 2 * DOOR.frame;
  const h = DOOR.h - DOOR.panel - 3 * DOOR.frame;
  const strips = lattice(w, h, DOOR.gap);
  expect(strips.filter((s) => s.lean === 1)).toHaveLength(strips.filter((s) => s.lean === -1).length);
  for (const s of strips) {
    const half = s.length / Math.SQRT2 / 2;
    expect(Math.abs(s.x) + half).toBeLessThanOrEqual(w / 2 + 1e-6);
    expect(Math.abs(s.y) + half).toBeLessThanOrEqual(h / 2 + 1e-6);
  }
});

it("a name's width: wide letters count for more, spacing for less, and an unknown letter leaves room", () => {
  expect(widthOf("Mm")).toBeGreaterThan(widthOf("Iil") * 2);
  expect(widthOf("Closet", -0.05)).toBeCloseTo(2.818, 3);
  expect(widthOf("क")).toBe(0.7);
  expect(widthOf("")).toBe(0);
});
