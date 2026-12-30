// The line of people a Rack store opens with (ADR 0042): where they stand, the sun, the room's colour, who is in it.
import { describe, expect, it, vi } from "vitest";
import { besideWords, contrast, dusk, LINE, mix, placeOf, rgb, ridge, ROOM, standAt, stride, toneOf } from "@/scenes/looks/plan.js";

vi.mock("server-only", () => ({}));
// the same catalogue without Next's cache round it
vi.mock("@/lib/api-server.js", async () => {
  const { fixturesDriver: d } = await import("@/lib/backend/fixtures/index.js");
  return { listPieces: d.listPieces, getPiece: d.getPiece, getWorld: d.fetchWorld };
});
const { rackDepartments, wornPieces } = await import("@/lib/rack-data.js");

const SITE = "closet-nepal.test";

describe("where they stand", () => {
  it("the line has no end", () => {
    expect(placeOf(0, 0, 7)).toBe(0);
    expect(placeOf(6, 0, 7)).toBe(-1);
    expect(placeOf(0, 6, 7)).toBe(1);
    expect(placeOf(2, 9, 7)).toBe(0);
  });

  it("one in front, square to you; the others in a wedge behind, turned to the middle, both sides alike", () => {
    expect(standAt(0, 7)).toEqual({ x: 0, z: 0, turn: 0, alpha: 1 });
    let [x, z] = [0, 0];
    for (const d of [1, 2, 3]) {
      const [l, r] = [standAt(-d, 7), standAt(d, 7)];
      expect(r.x).toBeGreaterThan(x);
      expect(r.z).toBeLessThan(z);
      expect(r.turn).toBeLessThan(0);
      expect([l.x, l.z, l.turn]).toEqual([-r.x, r.z, -r.turn]);
      [x, z] = [r.x, r.z];
    }
  });

  it("nobody jumps, comes nearer than the front, or is seen going round the end", () => {
    for (const n of [5, 6, 7, 8, 9]) {
      expect(standAt(n / 2, n).alpha).toBe(0);
      for (let d = -n / 2; d < n / 2; d += 0.01) {
        const [a, b] = [standAt(d, n), standAt(d + 0.01, n)];
        expect(Math.hypot(b.x - a.x, b.z - a.z)).toBeLessThan(0.05);
        expect(a.z).toBeLessThanOrEqual(0);
      }
    }
  });

  it("they step only while the line moves", () => {
    expect(stride(3, 0, 2)).toEqual({ up: 0, roll: expect.closeTo(0) });
    const up = Array.from({ length: 50 }, (_, i) => stride(i / 50, 1.5, 0).up);
    expect(Math.max(...up)).toBeGreaterThan(0.02);
    expect(Math.min(...up)).toBeGreaterThanOrEqual(0);
  });
});

describe("the sun", () => {
  it("stands behind whoever is in front, in their colour, and sets between two of them", () => {
    expect(dusk(0)).toEqual({ down: 0, share: 0 });
    expect(dusk(1)).toEqual({ down: expect.closeTo(0), share: 1 });
    expect(dusk(0.5).down).toBeGreaterThan(1);
    expect(dusk(0.5).share).toBeCloseTo(0.5);
  });
});

describe("beside the words", () => {
  it("one who has gone by is still seen, those before them would stand on the words", () => {
    for (const d of [-1, 0, 1, 3]) expect(besideWords(d)).toBe(1);
    for (const d of [-1.4, -2, -3]) expect(besideWords(d)).toBe(0);
  });
});

describe("the room", () => {
  it("can be read whatever they wear: the colour is seen on it, 3:1, and the text is 7:1", () => {
    const [ground, ink] = ["#e2e3df", "#161a1a"];
    for (const hex of ["#ffffff", "#000000", "#f4e9c8", "#c22312", "#1f4e8c", "#8a5a32", "#c9a24a", "#7fd0e0"]) {
      const tone = (toneOf(hex, ground, ink).match(/\d+/g) ?? []).map((v) => Number(v) / 255);
      const room = mix(rgb(ground), tone, ROOM);
      expect(contrast(tone, room), hex).toBeGreaterThanOrEqual(3);
      expect(contrast(rgb(ink), room), hex).toBeGreaterThanOrEqual(7);
    }
  });

  it("its hills are the same on the server and in the browser", () => {
    const tops = ridge(11, 90);
    expect(tops).toEqual(ridge(11, 90));
    expect(Math.min(...tops)).toBe(0);
    expect(Math.max(...tops)).toBe(1);
  });
});

describe("who is in it", () => {
  it("every piece photographed on somebody, as photos of people in the shop's own clothes", async () => {
    const looks = await wornPieces(SITE);
    expect(looks.length).toBeGreaterThanOrEqual(LINE.least);
    expect(looks.length).toBeLessThanOrEqual(LINE.most);
    for (const p of looks) expect(p.worn).toMatchObject({ url: expect.stringContaining("/worn/"), w: 960, h: 1240 });
  });

  it("nobody when a shop has no such photos: it opens on the closet", async () => {
    expect(await wornPieces("tana-bana.test")).toEqual([]);
  });

  it("whoever stands in it doesn't also hang from a rail", async () => {
    const line = new Set((await wornPieces(SITE)).map((p) => p.slug));
    for (const d of await rackDepartments(SITE)) expect(d.pieces.filter((p) => line.has(p.slug))).toEqual([]);
  });
});
