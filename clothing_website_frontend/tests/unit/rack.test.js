// The Rack (ADR 0022, 0024): where garments hang, how the rail settles, how cloth sways.
import { describe, expect, it } from "vitest";
import { CLOTH_SPRING, HEM_SPRING, MAX_SWAY, RAIL_SPRING, TURN, TWIST_SPRING, resist, settle, slot, spring, trail, wring } from "@/scenes/rack/path.js";
import { createHang } from "@/scenes/rack/hang.js";
import { arriving, MAX_WIND, tilt, wind } from "@/scenes/rack/path.js";
import { garmentShape, SHAPES } from "@/lib/garment-kind.js";

describe("slots on the rail", () => {
  it("the front piece is full size, square-on and solid", () => {
    expect(slot(0)).toEqual({ s: 1, turn: 0, alpha: 1, z: 100 });
  });

  it("the queue recedes: smaller, side-on, solid, stacked behind", () => {
    for (let o = 1; o < 8; o++) {
      const a = slot(o - 1);
      const b = slot(o);
      expect(b.s).toBeLessThan(a.s);
      expect(b.z).toBeLessThan(a.z);
      expect(b.alpha).toBe(1);
      expect(b.turn).toBe(TURN.queue);
    }
    expect(slot(7).s).toBeGreaterThan(0.4);
  });

  it("a piece leaves to the front: larger, nearer, gone by one step", () => {
    expect(slot(-0.5).s).toBeGreaterThan(1);
    expect(slot(-0.5).z).toBeGreaterThan(100);
    expect(slot(-1).alpha).toBe(0);
    expect(slot(-7).s).toBeLessThan(3);
  });

  it("moves without jumps", () => {
    for (let o = -1; o < 7; o += 0.01) {
      expect(Math.abs(slot(o + 0.01).s - slot(o).s)).toBeLessThan(0.01);
      expect(Math.abs(slot(o + 0.01).turn - slot(o).turn)).toBeLessThan(1);
    }
  });
});

describe("motion", () => {
  it("a step arrives in about half a second and never overshoots", () => {
    const r = { x: 0, v: 0 };
    let peak = 0;
    for (let t = 0; t < 0.55; t += 1 / 60) {
      spring(r, 1, RAIL_SPRING.k, RAIL_SPRING.c, 1 / 60);
      peak = Math.max(peak, r.x);
    }
    expect(r.x).toBeGreaterThan(0.97);
    expect(peak).toBeLessThanOrEqual(1.001);
  });

  it("feels the same at 60 and 120 frames a second", () => {
    const a = { x: 0, v: 0 };
    const b = { x: 0, v: 0 };
    for (let i = 0; i < 12; i++) spring(a, 1, RAIL_SPRING.k, RAIL_SPRING.c, 1 / 60);
    for (let i = 0; i < 24; i++) spring(b, 1, RAIL_SPRING.k, RAIL_SPRING.c, 1 / 120);
    expect(a.x).toBeCloseTo(b.x, 2);
  });

  it("cloth sways by speed, is capped, and rests within 2 s", () => {
    expect(trail(0.1)).toBeLessThan(trail(0.3));
    expect(trail(99)).toBe(MAX_SWAY);
    const c = { x: MAX_SWAY, v: 0 };
    for (let t = 0; t < 2; t += 1 / 60) spring(c, 0, CLOTH_SPRING.k, CLOTH_SPRING.c, 1 / 60);
    expect(Math.abs(c.x)).toBeLessThan(0.05);
  });

  it("the hem follows late and twists against the turn, and both rest within 3 s", () => {
    expect(HEM_SPRING.k).toBeLessThan(CLOTH_SPRING.k); // slower than the shoulders
    expect(wring(90)).toBeLessThan(0);
    expect(wring(1e6)).toBe(-16);
    for (const s of [HEM_SPRING, TWIST_SPRING]) {
      const h = { x: 10, v: 0 };
      for (let t = 0; t < 3; t += 1 / 60) spring(h, 0, s.k, s.c, 1 / 60);
      expect(Math.abs(h.x)).toBeLessThan(0.1);
    }
  });

  it("a slow drag lands on the nearest piece, a flick carries on, both stay on the rail", () => {
    expect(settle(1.4, 0, 1, 8)).toBe(1);
    expect(settle(1.6, 0, 1, 8)).toBe(2);
    expect(settle(1.2, 6, 1, 8)).toBe(2);
    expect(settle(2, 100, 1, 8)).toBe(4); // three on, at most
    expect(settle(0.1, -50, 0, 8)).toBe(0);
    expect(settle(7.2, 50, 7, 8)).toBe(7);
  });

  it("the ends resist", () => {
    expect(resist(3, 8)).toBe(3);
    expect(resist(-5, 8)).toBeGreaterThan(-0.36);
    expect(resist(20, 8)).toBeLessThan(7.36);
  });
});

describe("you move, the clothes answer (ADR 0026)", () => {
  it("a rail arrives as you reach it: down the bar at the bottom of the window, in front well before it fills the screen", () => {
    expect(arriving(1.2)).toBe(1.6);
    expect(arriving(0.6)).toBeGreaterThan(0.2);
    expect(arriving(0.2)).toBe(0);
    expect(arriving(-3)).toBe(0);
    for (let t = 1; t > 0; t -= 0.05) expect(arriving(t - 0.05)).toBeLessThanOrEqual(arriving(t));
  });

  it("walking by swings them, never past the limit, and standing still doesn't", () => {
    expect(wind(0)).toBeCloseTo(0);
    expect(wind(1)).toBeLessThan(0); // down the page: away from you
    expect(wind(-1)).toBeGreaterThan(0);
    expect(wind(500)).toBe(-MAX_WIND);
  });

  it("the bar follows your eye and is as the CSS has it when the rail fills the screen", () => {
    expect(tilt(0)).toBeCloseTo(0);
    expect(tilt(0.5)).toBeLessThan(0);
    expect(Math.abs(tilt(9))).toBeLessThanOrEqual(5.5);
  });

  it("the cloth follows its hanger down its length, then rests exactly", () => {
    const h = createHang();
    h.push({ pitch: 85, sway: 14 });
    let peak = { pitch: 0, flare: 0, at: 0, flareAt: 0 };
    let still = false;
    for (let i = 1; i < 60 * 2.6 && !still; i++) {
      still = h.step(1 / 60, {});
      const { pitch, flare } = h.swing;
      if (pitch > peak.pitch) peak = { ...peak, pitch, at: i };
      if (flare > peak.flare) peak = { ...peak, flare, flareAt: i };
    }
    expect(peak.pitch).toBeGreaterThan(4);
    expect(peak.pitch).toBeLessThan(MAX_WIND);
    expect(peak.flareAt).toBeGreaterThan(peak.at); // the hem arrives later
    expect(still).toBe(true);
  });

  it("no hand can throw a garment about", () => {
    const h = createHang();
    for (let i = 0; i < 100; i++) h.push({ sway: 999, pitch: 999, twist: 999 });
    for (let i = 0; i < 120; i++) {
      h.step(1 / 60, {});
      expect(Math.abs(h.swing.sway)).toBeLessThan(8);
      expect(Math.abs(h.swing.pitch)).toBeLessThan(15);
    }
  });
});

describe("what a piece is, from its name", () => {
  it.each([
    ["Boxy tee", "tee"],
    ["Dhaka overshirt", "shirt"],
    ["Crewneck sweatshirt", "knit"],
    ["Loopback hoodie", "hoodie"],
    ["Satin bomber", "jacket"],
    ["Two-piece suit", "blazer"],
    ["Camel overcoat", "coat"],
    ["Cargo trouser", "trousers"],
    ["Tiered maxi dress", "dress"],
    ["Velvet jumpsuit", "jumpsuit"],
    ["Terry playsuit", "jumpsuit"],
    ["Navy ribbed jumper", "knit"],
    ["Pleated midi skirt", "skirt"],
    ["Silk sari", "drape"],
    ["Embroidered kurta salwar", "kurta"],
    ["Something new", "shirt"],
  ])("%s is a %s", (name, shape) => {
    expect(garmentShape(name)).toBe(shape);
    expect(SHAPES).toContain(shape);
  });
});
