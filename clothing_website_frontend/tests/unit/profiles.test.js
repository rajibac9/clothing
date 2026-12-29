// Archetype profiles (BIBLE §10, rev 1.2): walks, threshold, light per
// dressing, footer and nav. ARCHETYPES §7 unit coverage.
import { createElement } from "react";
import { renderToStaticMarkup } from "react-dom/server";
import { describe, expect, it } from "vitest";
import { foldHalves, Plate } from "@/scenes/plates/Plate.jsx";
import { shadowOffsetMetres, shadowOffsetViewport } from "@/scenes/engine/shadow.js";
import { footerParts } from "@/sections/SiteFooter.jsx";
import { FIXTURE_WORLDS } from "@/worlds/index.js";
import { MAX_COLOPHON, validateWorld } from "@/worlds/schema.js";
import { HOME_WALK, landings, resolveBeats } from "@/worlds/stories/b-shutter/beats.js";
import { CROPS, PLATE_CROP, PLATES } from "@/worlds/stories/b-shutter/plates.js";
import { PROFILE_OF, PROFILES, railStations, resolveProfile } from "@/worlds/stories/b-shutter/profiles.js";
import { LIGHT, lightLabel, litStation, STATIONS } from "@/worlds/stories/b-shutter/stations.js";

const kalo = /** @type {import("@/worlds/schema.js").World} */ (FIXTURE_WORLDS["closet-nepal.test"]);
const tana = /** @type {import("@/worlds/schema.js").World} */ (FIXTURE_WORLDS["tana-bana.test"]);

/**
 * Everything present: hero with details, two rail pieces, an index, a shop.
 * @type {{ hero: string, rail: string[], heroHasDetails: boolean, hasIndex: boolean, hasShop: boolean, hasAtelier?: boolean }}
 */
const ALL ={ hero: "h", rail: ["a", "b"], heroHasDetails: true, hasIndex: true, hasShop: true, hasAtelier: true };
const beats = (/** @type {readonly import("@/worlds/stories/b-shutter/beats.js").Block[]} */ walk, have = ALL) =>
  resolveBeats(walk, have).flatMap((b) => b.beats);
const stations = (/** @type {readonly import("@/worlds/stories/b-shutter/beats.js").Block[]} */ walk) =>
  resolveBeats(walk, ALL)
    .filter((b) => b.kind === "station")
    .map((b) => b.station);

describe("profiles: walks (BIBLE §10)", () => {
  it("every archetype maps to a profile; minimal walks as streetwear, bridal as traditional", () => {
    expect(PROFILE_OF).toEqual({
      streetwear: "streetwear",
      minimal: "streetwear",
      formal: "formal",
      traditional: "traditional",
      bridal: "traditional",
      womenswear: "womenswear",
    });
    expect(resolveProfile(kalo).id).toBe("streetwear");
    expect(resolveProfile(tana).id).toBe("traditional");
    expect(resolveProfile({ archetype: "bridal" }).id).toBe("traditional");
    expect(resolveProfile({ archetype: "nope" }).id).toBe("streetwear");
  });

  it("streetwear is today's walk, unchanged", () => {
    expect(PROFILES.streetwear.walk).toBe(HOME_WALK);
    expect(beats(PROFILES.streetwear.walk)).toEqual(["B0", "B1", "B2", "B3", "B4", "B5", "B5b", "B6", "B7", "B8", "B9"]);
    expect(stations(PROFILES.streetwear.walk)).toEqual(["door", "rail-a", "rail-a"]);
  });

  it("traditional: the register first, then rail-b, the tailor's table, rail-a", () => {
    expect(beats(PROFILES.traditional.walk)).toEqual(["B0", "B1", "B2", "B3", "B6", "B5b", "B4", "B4a", "B5", "B7", "B8", "B9"]);
    expect(stations(PROFILES.traditional.walk)).toEqual(["door", "rail-b", "rail-a"]);
    const rail1 = PROFILES.traditional.walk.find((b) => b.id === "rail-1");
    expect(rail1?.pose).toBe(1); // rail-a at x 0.62 on desktop
  });

  it("B4a drops when the atelier is off (as B5b does without detail stills)", () => {
    expect(beats(PROFILES.traditional.walk, { ...ALL, hasAtelier: false })).not.toContain("B4a");
    const { hasAtelier: _unset, ...noAtelierFlag } = ALL;
    expect(beats(PROFILES.traditional.walk, noAtelierFlag)).not.toContain("B4a");
  });

  it("formal: up close first as offset-3-9; womenswear: traditional without B4a", () => {
    expect(beats(PROFILES.formal.walk)).toEqual(["B0", "B1", "B2", "B3", "B5b", "B4", "B5", "B6", "B7", "B8", "B9"]);
    expect(PROFILES.formal.walk.find((b) => b.id === "up-close")?.recipe).toBe("offset-3-9");
    expect(beats(PROFILES.womenswear.walk)).toEqual(["B0", "B1", "B2", "B3", "B6", "B5b", "B4", "B5", "B7", "B8", "B9"]);
    expect(stations(PROFILES.womenswear.walk)).toEqual(["door", "rail-b", "rail-a"]);
  });

  it("invariants: the door is the first station everywhere; B4a is a cut, never a station; two rail stations each", () => {
    for (const p of Object.values(PROFILES)) {
      const first = p.walk.find((b) => b.kind === "station");
      expect(first?.slot, p.id).toBe("hero");
      expect(p.walk[0].id).toBe("street");
      expect(p.walk.at(-1)?.id).toBe("loop");
      expect(railStations(p.walk)).toBe(2);
      const atelier = p.walk.find((b) => b.id === "atelier");
      if (atelier) {
        expect(atelier.kind).toBe("cut");
        expect(atelier.station).toBeUndefined();
        expect(atelier.recipe).toBe("offset-5-7");
      }
    }
  });

  it("every block names its layout recipe from the vocabulary", () => {
    const vocabulary = ["rail", "offset-5-7", "offset-3-9", "cut", "detail-strip", "index"];
    for (const p of Object.values(PROFILES)) for (const b of p.walk) expect(vocabulary, `${p.id}/${b.id}`).toContain(b.recipe);
  });

  it("the door lands at 0.45 in every profile (path 0 unchanged)", () => {
    for (const p of Object.values(PROFILES)) expect(landings(resolveBeats(p.walk, ALL)).door).toBe(0.45);
  });

  it("thresholds: roll-up for streetwear and formal (formal holds the door light 900 ms), fold otherwise", () => {
    expect(PROFILES.streetwear.threshold).toBe("roll-up");
    expect(PROFILES.formal.threshold).toBe("roll-up");
    expect(PROFILES.formal.doorHoldMs).toBe(900);
    expect(PROFILES.traditional.threshold).toBe("fold");
    expect(PROFILES.womenswear.threshold).toBe("fold");
  });
});

describe("fold threshold", () => {
  it("splits the opening at the centre seam", () => {
    const [l, r] = foldHalves(PLATES.P2.clip ?? { x: 0, y: 0, w: 0, h: 0 });
    expect(l.rect).toEqual({ x: 365, y: 372, w: 135, h: 292 });
    expect(r.rect).toEqual({ x: 500, y: 372, w: 135, h: 292 });
  });

  it("draws P2 twice, each leaf in its own half-clip, moved by the same --rise", () => {
    const html = renderToStaticMarkup(createElement(Plate, { plate: PLATES.P2, crops: CROPS.street, uid: "t", fold: true }));
    expect(html).toContain('data-motion="fold"');
    expect(html.match(/<clipPath/g)?.length).toBe(2);
    expect(html.match(/--clip-w:135px/g)?.length).toBe(2);
    const rolled = renderToStaticMarkup(createElement(Plate, { plate: PLATES.P2, crops: CROPS.street, uid: "t" }));
    expect(rolled).toContain('data-motion="shutter"');
    expect(rolled.match(/<clipPath/g)?.length).toBe(1);
  });
});

describe("light per dressing (BIBLE §3 rev 1.2)", () => {
  it("concrete keeps today's grazing (door 20°, bays 15°), hard 0.4", () => {
    const door = litStation(STATIONS.door, "concrete");
    expect(door.light.grazing).toBe(20);
    expect(litStation(STATIONS["rail-a"], "concrete").light.grazing).toBe(15);
    expect(door.shadow.softness).toBe(0.4);
    expect(lightLabel(door)).toBe("hard 0.4 / 20°");
  });

  it("textile: soft 0.8, grazing 25° → door shadow 12.9 cm along, 6.6 cm down", () => {
    const door = litStation(STATIONS.door, "textile");
    expect(door.shadow.softness).toBe(0.8);
    expect(lightLabel(litStation(STATIONS["rail-b"], "textile"))).toBe("soft 0.8 / 25°");
    const m = shadowOffsetMetres(door.shadow, door.light);
    expect(m.x_m * 100).toBeCloseTo(12.9, 1);
    expect(m.y_m * 100).toBeCloseTo(6.6, 1);
  });

  it("the derived shadows differ between dressings; the side never does", () => {
    for (const id of Object.keys(STATIONS)) {
      const c = shadowOffsetViewport(litStation(STATIONS[id], "concrete"), "phone");
      const t = shadowOffsetViewport(litStation(STATIONS[id], "textile"), "phone");
      expect(c.x).not.toBeCloseTo(t.x, 3);
      expect(c.x).toBeGreaterThan(0);
      expect(t.x).toBeGreaterThan(0);
    }
    expect(Object.keys(LIGHT)).toEqual(["concrete", "textile"]);
    expect(litStation(STATIONS.door, undefined).shadow.softness).toBe(LIGHT.concrete.softness);
  });
});

describe("K06 placeholder (B4a, /atelier)", () => {
  it("is a station-free interior plate with the same export shapes as the rest", () => {
    expect(PLATES.P7.key).toBe("K06");
    expect(PLATES.P7.runtimeLight).toBe(false);
    expect(PLATE_CROP.P7).toBe("table");
    const { phone, desktop } = CROPS.table;
    expect((phone.y1 - phone.y0) / (phone.x1 - phone.x0)).toBeCloseTo(2); // 540×1080
    expect((desktop.x1 - desktop.x0) / (desktop.y1 - desktop.y0)).toBeCloseTo(1.6); // 1600×1000
  });
});

describe("footer and nav per profile", () => {
  it("streetwear: rooms → legal; traditional: colophon → branches → rooms → legal", () => {
    expect(footerParts(kalo)).toEqual(["rooms", "legal"]);
    expect(footerParts(tana)).toEqual(["colophon", "branches", "rooms", "legal"]);
  });

  it("no colophon in the data → no colophon line, never an invented one", () => {
    expect(footerParts({ ...tana, colophon: null })).toEqual(["branches", "rooms", "legal"]);
  });

  it("nav: same places, different phrasing", () => {
    expect(resolveProfile(kalo).nav).toMatchObject({ rail: "Rail", visit: "Visit", bag: "Bag" });
    expect(resolveProfile(tana).nav).toMatchObject({ rail: "The collection", visit: "Visit us", bag: "Your bag" });
  });

  it("colophon: optional, one line, ≤ 80 characters", () => {
    expect(validateWorld({ ...tana, colophon: null }).ok).toBe(true);
    expect(validateWorld({ ...kalo, colophon: undefined }).ok).toBe(true);
    expect(validateWorld(tana).ok).toBe(true);
    for (const bad of ["", "  ", "x".repeat(MAX_COLOPHON + 1), "two\nlines", 42]) {
      expect(validateWorld({ ...tana, colophon: bad }).errors.join(" "), String(bad)).toMatch(/colophon/);
    }
  });
});
