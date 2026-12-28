import { describe, expect, it } from "vitest";
import { activeIndex, pinProgress, shutterAt, warmBlocks } from "@/scenes/engine/progress.js";
import { shadowOffsetMetres, shadowOffsetViewport } from "@/scenes/engine/shadow.js";
import { rectInCrop } from "@/scenes/plates/crop.js";
import { getEngineState, resetEngine, setEngineState, subscribeEngine } from "@/scenes/engine/store.js";
import { HOME_WALK, landings, resolveBeats } from "@/worlds/stories/b-shutter/beats.js";
import { CROPS, K01, PLATES } from "@/worlds/stories/b-shutter/plates.js";
import { desktopPose, STATIONS, stationFit } from "@/worlds/stories/b-shutter/stations.js";

describe("walk scroll maths", () => {
  it("pins from top 0 to the end of the block", () => {
    const vh = 780;
    const h = 1.45 * vh; // street: one screen + 0.45 of scroll
    expect(pinProgress(100, h, vh)).toBe(0);
    expect(pinProgress(0, h, vh)).toBe(0);
    expect(pinProgress(-0.225 * vh, h, vh)).toBeCloseTo(0.5);
    expect(pinProgress(-vh, h, vh)).toBe(1);
    expect(pinProgress(-10, vh, vh)).toBe(1); // a block with no scroll length
  });

  it("the block on screen is the last one whose top reached the top", () => {
    expect(activeIndex([50, 400])).toBe(-1);
    expect(activeIndex([0, 351, 1287])).toBe(0);
    expect(activeIndex([-351, 0.4, 936])).toBe(1);
    expect(activeIndex([-900, -549, -10])).toBe(2);
  });

  it("shutter: open rests 15% and rises over 0.40 of 0.45; closed 0→100% over 0.30; loop falls to rest", () => {
    expect(shutterAt("shutter-rise", 0, { open: true, riseShare: 0.4 / 0.45 })).toBeCloseTo(0.15);
    expect(shutterAt("shutter-rise", 0.4 / 0.45, { open: true, riseShare: 0.4 / 0.45 })).toBeCloseTo(1);
    expect(shutterAt("shutter-rise", 0, { open: false, riseShare: 0.3 / 0.45 })).toBe(0);
    expect(shutterAt("shutter-rise", 0.5 / 1.5, { open: false, riseShare: 0.3 / 0.45 })).toBeCloseTo(0.5);
    expect(shutterAt("shutter-rise", 1, { open: false, riseShare: 0.3 / 0.45 })).toBe(1);
    expect(shutterAt("shutter-fall", 0, { open: true, riseShare: 0 })).toBe(1);
    expect(shutterAt("shutter-fall", 1, { open: true, riseShare: 0 })).toBeCloseTo(0.15);
    expect(shutterAt("shutter-fall", 1, { open: false, riseShare: 0 })).toBe(0);
  });
});

describe("derived shadow vs BIBLE §3 reference values", () => {
  it("door (6 cm, 20°/25°): 16.5 cm along, 8.2 cm down; 0.275 vw, 0.068 vh on phone", () => {
    const m = shadowOffsetMetres(STATIONS.door.shadow, STATIONS.door.light);
    expect(m.x_m * 100).toBeCloseTo(16.5, 1);
    expect(m.y_m * 100).toBeCloseTo(8.2, 1);
    const v = shadowOffsetViewport(STATIONS.door, "phone");
    expect(v.x).toBeCloseTo(0.275, 3);
    expect(v.y).toBeCloseTo(0.068, 3);
  });

  it("bays (6 cm, 15°/22°): 22.4 cm along, 9.4 cm down", () => {
    for (const id of ["rail-a", "rail-b"]) {
      const m = shadowOffsetMetres(STATIONS[id].shadow, STATIONS[id].light);
      expect(m.x_m * 100).toBeCloseTo(22.4, 1);
      expect(m.y_m * 100).toBeCloseTo(9.4, 1);
    }
  });

  it("falls right with light from the left, left with light from the right", () => {
    expect(shadowOffsetMetres({ standoff_m: 0.06 }, { side: "left", grazing: 20, elevation: 25 }).x_m).toBeGreaterThan(0);
    expect(shadowOffsetMetres({ standoff_m: 0.06 }, { side: "right", grazing: 20, elevation: 25 }).x_m).toBeLessThan(0);
  });
});

describe("plate geometry matches BIBLE §2 at 390×780 and 1440×900", () => {
  const px = (/** @type {number} */ pct, /** @type {number} */ size) => (pct / 100) * size;

  it("K01 phone: board y 80–135, opening y 167–452", () => {
    const board = rectInCrop(K01.board, CROPS.street.phone);
    expect(px(board.top, 780)).toBeCloseTo(80, -0.5);
    expect(px(board.top + board.height, 780)).toBeCloseTo(135, -0.5);
    const opening = rectInCrop(K01.opening, CROPS.street.phone);
    expect(px(opening.top, 780)).toBeCloseTo(167, -0.5);
    expect(px(opening.top + opening.height, 780)).toBeCloseTo(452, -0.5);
  });

  it("K01 desktop: board ≈ y 93–194 (202 px/m)", () => {
    const board = rectInCrop(K01.board, CROPS.street.desktop);
    expect(Math.abs(px(board.top, 900) - 93)).toBeLessThan(6);
    expect(Math.abs(px(board.top + board.height, 900) - 194)).toBeLessThan(6);
  });

  it("the shutter clip is the opening, and moving plates say how they move", () => {
    expect(PLATES.P2.clip).toEqual({ x: K01.opening.x, y: K01.opening.y, w: K01.opening.w, h: K01.opening.h });
    expect(PLATES.P2.motion).toBe("shutter");
    expect(PLATES.P5.motion).toBe("push");
    expect(PLATES.P6.motion).toBe("push");
  });

  it("night tint only on exterior plates; never on station walls", () => {
    for (const id of ["P1", "P2", "P5", "P6"]) expect(PLATES[id].runtimeLight).toBe(true);
    for (const id of ["P3", "P4", "P4B"]) expect(PLATES[id].runtimeLight).toBe(false);
    for (const s of Object.values(STATIONS)) expect(s.runtimeLight).toBe(false);
  });

  it("no plate ships a generated still before approval", () => {
    for (const plate of Object.values(PLATES)) expect(plate.src).toBeNull();
  });
});

describe("stations", () => {
  it("phone rail at 44 px of 780, and the door box is 554 px (44–598)", () => {
    expect(STATIONS.door.anchor.phone.railY * 780).toBeCloseTo(44, 0);
    expect(STATIONS.door.garment.phone).toEqual({ boxTopPx: 44, boxH: 554 });
    expect(780 - 44 - 554).toBe(182); // the dock
  });

  it("rail-a alternates desktop poses 0.36 / 0.62; rail-b sits at 0.44 (phone) / 0.58", () => {
    expect(desktopPose(STATIONS["rail-a"], 0).x).toBe(0.36);
    expect(desktopPose(STATIONS["rail-a"], 1).x).toBe(0.62);
    expect(desktopPose(STATIONS["rail-a"], 2).x).toBe(0.36);
    expect(STATIONS["rail-b"].anchor.phone.x).toBe(0.44);
    expect(desktopPose(STATIONS["rail-b"], 5).x).toBe(0.58);
  });

  it("door hangs at x 0.50 on phone and desktop, so both crops share the bar (BIBLE rev 1.1)", () => {
    expect(STATIONS.door.anchor.phone.x).toBe(0.5);
    expect(desktopPose(STATIONS.door, 0).x).toBe(0.5);
  });

  it("rail-a pose 0 at x 0.36 capped at 624 px still ends at 830 px", () => {
    expect(Math.round(0.36 * 1440 + 624 / 2)).toBe(830);
  });

  it("wide-garment rule: ≤ 0.714 fits, ≤ 0.80 height-bound, above that off stations", () => {
    expect(stationFit(null)).toBe("fits");
    expect(stationFit({ aspect: 0.6 })).toBe("fits");
    expect(stationFit({ aspect: 0.714 })).toBe("fits");
    expect(stationFit({ aspect: 0.75 })).toBe("height-bound");
    expect(stationFit({ w: 800, h: 1000 })).toBe("height-bound");
    expect(stationFit({ aspect: 0.81 })).toBe("off-station");
  });
});

describe("home walk manifest", () => {
  it("lands each beat where the storyboard says (screens)", () => {
    expect(landings(HOME_WALK)).toEqual({
      street: 0,
      door: 0.45,
      "rail-0": 1.65,
      "rail-1": 2.85,
      "up-close": 4.05,
      index: 4.85,
      roof: 5.65,
      loop: 7.85,
    });
    const total = HOME_WALK.reduce((s, b) => s + b.len, 0);
    expect(Math.round(total * 100) / 100).toBe(8.45); // + footer ≈ 9.45 screens
  });

  it("drops blocks a store has no content for, keeping order", () => {
    const all = resolveBeats(HOME_WALK, { hero: "H", rail: ["A", "B"], heroHasDetails: true, hasIndex: true, hasShop: true });
    expect(all.map((b) => b.id)).toEqual(HOME_WALK.map((b) => b.id));
    expect(all.find((b) => b.id === "door")?.piece).toBe("H");
    expect(all.find((b) => b.id === "rail-1")?.piece).toBe("B");

    const thin = resolveBeats(HOME_WALK, { hero: "H", rail: ["A"], heroHasDetails: false, hasIndex: true, hasShop: true });
    expect(thin.map((b) => b.id)).toEqual(["street", "door", "rail-0", "index", "roof", "loop"]);
    expect(thin.map((b) => b.index)).toEqual([0, 1, 2, 3, 4, 5]);

    const none = resolveBeats(HOME_WALK, { hero: null, rail: [], heroHasDetails: false, hasIndex: false, hasShop: true });
    expect(none.map((b) => b.id)).toEqual(["street", "roof", "loop"]);
  });
});

describe("engine store", () => {
  it("notifies only on change", () => {
    resetEngine();
    let calls = 0;
    const off = subscribeEngine(() => calls++);
    setEngineState({ beat: "B3", station: "door" });
    setEngineState({ beat: "B3", station: "door" });
    expect(calls).toBe(1);
    expect(getEngineState()).toMatchObject({ beat: "B3", station: "door", tier: "t0" });
    off();
    setEngineState({ beat: "B4" });
    expect(calls).toBe(1);
    resetEngine();
  });
});

describe("warm-ahead loading (BIBLE §7 steps 6, 7, 9)", () => {
  // street, door, rail-0, rail-1, index, roof (lead 3), loop
  const leads = [1, 1, 1, 1, 1, 3, 1];
  it("always warms the next block", () => {
    expect(warmBlocks(-1, leads, false)).toEqual([0]);
    expect(warmBlocks(0, leads, false)).toEqual([1]);
    expect(warmBlocks(1, leads, false)).toEqual([2]);
  });
  it("warms the roof from three blocks out (the last rail station ≈ 70% of the rail section)", () => {
    expect(warmBlocks(2, leads, false)).toEqual([3, 5]);
    expect(warmBlocks(4, leads, false)).toEqual([5]);
  });
  it("Save-Data or 2G: the next block only", () => {
    expect(warmBlocks(2, leads, true)).toEqual([3]);
    expect(warmBlocks(6, leads, true)).toEqual([]);
  });
  it("treats a missing or bad lead as 1", () => {
    expect(warmBlocks(0, [1, 0, NaN, 1], false)).toEqual([1]);
  });
});

