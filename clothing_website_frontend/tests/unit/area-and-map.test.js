import { describe, expect, it, vi } from "vitest";
import { searchAreas, sound } from "@/lib/area-search.js";
import { fixturesDriver } from "@/lib/backend/fixtures/index.js";
import { inNepal, kmBetween, moved, tilesFor, toLatLng, toPixels } from "@/lib/slippy.js";

vi.mock("server-only", () => ({}));

const districts = /** @type {import("@/lib/contracts.js").DeliveryDistrict[]} */ (await fixturesDriver.checkout?.areas("closet-nepal.test"));
const find = (/** @type {string} */ typed) => searchAreas(districts, typed).map((p) => `${p.area[0]}, ${p.district.name}`);

describe("finding an area", () => {
  it("however it is spelled", () => {
    expect(new Set(["Baneshwor", "baneswar", "Baneshwar"].map(sound)).size).toBe(1);
    expect(find("baneswar")).toEqual(expect.arrayContaining(["Baneshwor, Lalitpur", "New Baneshwor, Kathmandu"]));
    expect(find("banehswr")).toContain("New Baneshwor, Kathmandu"); // further off: by its consonants
    expect(find("bansbari")).toContain("Bansbari, Kathmandu");
  });
  it("by more than one word, the district among them", () => {
    expect(find("halan kaski")[0]).toBe("Halanchowk, Kaski");
    expect(find("chowk jhapa").every((p) => p.endsWith("Jhapa"))).toBe(true);
  });
  it("says nothing to a letter, or to nonsense", () => {
    expect(find("b")).toEqual([]);
    expect(find("  ")).toEqual([]);
    expect(find("zzqx")).toEqual([]);
    expect(find("a").length + find("chowk").length).toBe(8);
  });
});

describe("the map's arithmetic", () => {
  const PATAN = /** @type {[number, number]} */ ([27.6788, 85.3206]);
  it("there and back again", () => {
    const [lat, lng] = toLatLng(toPixels(PATAN, 17), 17);
    expect(lat).toBeCloseTo(PATAN[0], 6);
    expect(lng).toBeCloseTo(PATAN[1], 6);
  });
  it("the tile in the middle is the one OpenStreetMap has for that place", () => {
    const mid = tilesFor(PATAN, 14, 10, 10);
    expect(mid.map((t) => t.key)).toContain("14/12075/6880");
  });
  it("covers the box, and asks for nothing out of sight", () => {
    const tiles = tilesFor(PATAN, 15, 358, 300);
    expect(Math.min(...tiles.map((t) => t.left))).toBeLessThanOrEqual(0);
    expect(Math.max(...tiles.map((t) => t.left + 256))).toBeGreaterThanOrEqual(358);
    expect(Math.max(...tiles.map((t) => t.top + 256))).toBeGreaterThanOrEqual(300);
    expect(tiles.every((t) => t.left > -256 && t.left < 358 && t.top > -256 && t.top < 300)).toBe(true);
  });
  it("pulling the map right looks further west, and never out of Nepal", () => {
    expect(moved(PATAN, 15, 100, 0)[1]).toBeLessThan(PATAN[1]);
    expect(inNepal(moved(PATAN, 7, 5000, -5000))).toBe(true);
    expect(inNepal([28.61, 77.2])).toBe(false); // Delhi
  });
  it("Kathmandu to Pokhara is about 140 km", () => expect(kmBetween([27.7083, 85.3206], [28.2095, 83.9914])).toBeCloseTo(142, -1));
});
