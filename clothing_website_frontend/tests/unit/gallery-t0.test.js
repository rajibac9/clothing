import { readFileSync } from "node:fs";
import { describe, expect, it } from "vitest";
import { FIXTURE_WORLDS } from "@/worlds/index.js";
import { parseT0, stillFor, stillKey, stillVars } from "@/scenes/gallery/t0.js";

const host = "closet-nepal.test";
const world = { host, tokens: /** @type {any} */ (FIXTURE_WORLDS[host]).tokens };
const manifest = () => JSON.parse(readFileSync(`public/assets/gallery/${host}/manifest.json`, "utf8"));

describe("gallery T0 stills (ADR 0020)", () => {
  it("keys a shape the same from the raw ratio and from data-aspect", () => {
    const raw = 0.66651;
    expect(stillKey(raw)).toBe(stillKey(Number(raw.toFixed(4))));
    expect(stillKey(2 / 3)).toBe("0.667");
  });

  it("reads the baked manifest for its own store, with a still for every bay", () => {
    const m = manifest();
    const t0 = parseT0(m, world);
    expect(t0).not.toBeNull();
    for (const bay of m.bays) expect(t0?.stills[bay.still]).toBeTruthy();
  });

  it("rejects another store, other colours, and foreign URLs", () => {
    expect(parseT0(manifest(), { ...world, host: "tana-bana.test" })).toBeNull();
    expect(parseT0(manifest(), { ...world, tokens: { ...world.tokens, ground: "#ffffff" } })).toBeNull();
    const m = manifest();
    for (const s of Object.values(m.stills)) /** @type {any} */ (s).phone.avif = "https://elsewhere.example/x.avif";
    expect(parseT0(m, world)).toBeNull();
    expect(parseT0(null, world)).toBeNull();
  });

  it("places a still with frame vars for both variants", () => {
    const t0 = parseT0(manifest(), world);
    const key = Object.keys(t0?.stills ?? {})[0];
    const still = stillFor(t0, Number(key));
    expect(still).toBeTruthy();
    const v = stillVars(/** @type {any} */ (still));
    for (const k of ["phone", "desk"]) {
      for (const p of ["fx", "fy", "fw", "fh", "sa"]) expect(Number(v[`--${p}-${k}`])).toBeGreaterThan(0);
    }
    expect(stillFor(t0, 0.123)).toBeNull();
    expect(stillFor(null, 0.667)).toBeNull();
  });
});
