// The turning table's maths (ADR 0030): one ring, no end, always the short way round.
import { describe, expect, it } from "vitest";
import { DISC, frontOf, offsetOf, seat, seatsFor, settleSeat, towards, WIRES } from "@/scenes/table/ring.js";

describe("where things stand", () => {
  it("the one in front is full size, in the middle and square on", () => {
    expect(seat(0, 8)).toEqual({ s: 1, sx: 0, turn: 0, z: 100 });
  });

  it("the rest are smaller the further round they are, left mirrors right, and nothing is ever edge-on", () => {
    for (const n of [6, 7, 8, 14]) {
      let last = 1;
      for (let o = 1; o <= n / 2; o++) {
        const right = seat(o, n);
        const left = seat(-o, n);
        expect(right.s).toBeLessThan(last);
        expect(left.s).toBe(right.s);
        expect(left.sx).toBeCloseTo(-right.sx, 4);
        expect(Math.abs(right.turn)).toBeLessThanOrEqual(30);
        last = right.s;
      }
    }
  });

  it("every thing stands on the table, and the front wires are apart", () => {
    for (let o = -4; o < 4; o += 0.25) expect(Math.abs(seat(o, 8).sx)).toBeLessThan(DISC.a);
    expect(DISC.back).toBeGreaterThan(1 - seat(4, 8).s);
    expect(WIRES[0].x).toBeCloseTo(-WIRES[1].x, 4);
  });

  it("one or two things don't spread round a whole table", () => {
    expect([1, 2, 6, 7].map(seatsFor)).toEqual([6, 6, 6, 7]);
  });
});

describe("turning", () => {
  it("goes the short way round, past the end", () => {
    expect(offsetOf(7, 0, 8)).toBe(-1);
    expect(towards(7, 0, 8)).toBe(-1);
    expect(towards(0, 7, 8)).toBe(8);
    expect(towards(0, -16, 8)).toBe(-16);
    expect(frontOf(-1, 8, 8)).toBe(7);
    expect(frontOf(17, 8, 8)).toBe(1);
  });

  it("a third of a seat means the next one; less goes back; a flick runs on, at most three", () => {
    expect(settleSeat(0.34, 0, 0, 8, 8)).toBe(1);
    expect(settleSeat(-0.34, 0, 0, 8, 8)).toBe(-1);
    expect(settleSeat(0.2, 0, 0, 8, 8)).toBe(0);
    expect(settleSeat(0.4, 9, 0, 8, 8)).toBe(2);
    expect(settleSeat(2, 100, 0, 8, 8)).toBe(3);
  });

  it("never stops on an empty seat", () => {
    for (const n of [1, 2, 3, 5]) {
      const seats = seatsFor(n);
      for (let at = -7; at <= 7; at += 0.5) {
        const to = settleSeat(at, 0, Math.round(at), n, seats);
        expect(((to % seats) + seats) % seats, `${n} things, from ${at}`).toBeLessThan(n);
        expect(frontOf(to, n, seats)).toBe(((to % seats) + seats) % seats);
      }
    }
  });
});
