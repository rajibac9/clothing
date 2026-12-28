import { readFileSync } from "node:fs";
import { describe, expect, it } from "vitest";
import { containTop, dockWidthPx, gutterPx, stationBox } from "@/scenes/engine/placement.js";
import { desktopPose, STATIONS } from "@/worlds/stories/b-shutter/stations.js";

const css = (/** @type {string} */ p) => readFileSync(new URL(`../../src/${p}`, import.meta.url), "utf8");

describe("station placement (mirrors Station.module.css)", () => {
  it("uses the same clamps as the CSS", () => {
    expect(css("styles/tokens.css")).toContain("--gutter: clamp(1rem, 3.2vw, 3.75rem)");
    expect(css("sections/Station.module.css")).toContain("--dock-w: clamp(18rem, 26vw, 24rem)");
    expect(gutterPx(1440)).toBeCloseTo(46.08);
    expect(gutterPx(390)).toBe(16);
    expect(gutterPx(2560)).toBe(60);
    expect(dockWidthPx(1440)).toBeCloseTo(374.4);
    expect(dockWidthPx(1024)).toBe(288);
    expect(dockWidthPx(1920)).toBe(384);
  });

  it("desktop door at 1440×900: 507 px wide, 467–973, centred, clear of the dock (BIBLE rev 1.1)", () => {
    const b = stationBox(STATIONS.door, desktopPose(STATIONS.door, 0), { width: 1440, height: 900 });
    expect(b.mode).toBe("desktop");
    expect(b.box.w).toBeCloseTo(506.88, 1);
    expect(Math.round(b.box.x)).toBe(467);
    expect(Math.round(b.box.x + b.box.w)).toBe(973);
    expect(b.box.y).toBeCloseTo(72);
    expect(b.box.h).toBe(720);
    expect(Math.round(b.dock.x)).toBe(1020);
    expect(Math.round(b.dock.x + b.dock.w)).toBe(1394);
    expect(b.box.x + b.box.w).toBeLessThan(b.dock.x);
  });

  it("rail-a pose 0 (x 0.36) is capped at 624 px and ends at 830; pose 1 (0.62) mirrors the dock", () => {
    const a0 = stationBox(STATIONS["rail-a"], desktopPose(STATIONS["rail-a"], 0), { width: 1440, height: 900 });
    expect(a0.box.w).toBe(624);
    expect(Math.round(a0.box.x + a0.box.w)).toBe(830);
    expect(a0.mirror).toBe(false);
    const a1 = stationBox(STATIONS["rail-a"], desktopPose(STATIONS["rail-a"], 1), { width: 1440, height: 900 });
    expect(a1.mirror).toBe(true);
    expect(a1.dock.x).toBeCloseTo(46.08);
    expect(a1.box.x).toBeGreaterThan(a1.dock.x + a1.dock.w);
    expect(a1.box.x + a1.box.w).toBeLessThanOrEqual(1440 - gutterPx(1440));
  });

  it("no garment runs under the dock or off the open edge at 1440, 1280 and 1024", () => {
    for (const [width, height] of [[1440, 900], [1280, 800], [1024, 768]]) {
      for (const spec of Object.values(STATIONS)) {
        spec.anchor.desktop.forEach((pose) => {
          const b = stationBox(spec, pose, { width, height });
          const g = gutterPx(width);
          expect(b.box.x).toBeGreaterThanOrEqual(g - 0.01);
          expect(b.box.x + b.box.w).toBeLessThanOrEqual(width - g + 0.01);
          const clear = b.mirror ? b.box.x >= b.dock.x + b.dock.w : b.box.x + b.box.w <= b.dock.x;
          expect(clear, `${spec.id} x ${pose.x} at ${width}`).toBe(true);
        });
      }
    }
  });

  it("phone 390×780: box 44–598, dock 182, image shifted by (x − 0.5)·W", () => {
    const door = stationBox(STATIONS.door, desktopPose(STATIONS.door, 0), { width: 390, height: 780 });
    expect(door.mode).toBe("phone");
    expect(door.box.y).toBeCloseTo(44, 0);
    expect(door.box.y + door.box.h).toBe(598);
    expect(door.dock).toEqual({ x: 0, y: 598, w: 390, h: 182 });
    const b = stationBox(STATIONS["rail-b"], desktopPose(STATIONS["rail-b"], 0), { width: 390, height: 780 }, { aspect: 0.5 });
    expect(b.image.x - (390 - b.image.w) / 2).toBeCloseTo((0.44 - 0.5) * 390);
    expect(b.image.h).toBeCloseTo(b.box.h);
  });

  it("the derived shadow falls right and down (light from the left)", () => {
    const b = stationBox(STATIONS.door, desktopPose(STATIONS.door, 0), { width: 1440, height: 900 });
    expect(b.shadow.dx).toBeGreaterThan(0);
    expect(b.shadow.dy).toBeGreaterThan(0);
  });
});

describe("containTop", () => {
  const box = { x: 10, y: 20, w: 400, h: 500 };
  it("height-bound for tall cut-outs, centred and pinned to the top", () => {
    expect(containTop(box, 0.5)).toEqual({ x: 85, y: 20, w: 250, h: 500 });
  });
  it("width-bound for wide cut-outs, still pinned to the top", () => {
    expect(containTop(box, 2)).toEqual({ x: 10, y: 20, w: 400, h: 200 });
  });
  it("unknown aspect fills the box", () => {
    expect(containTop(box, null)).toEqual(box);
  });
});
