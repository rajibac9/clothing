import { describe, expect, it, vi } from "vitest";
import { fixturesDriver } from "@/lib/backend/fixtures/index.js";
import { AVAILABLE_CAP, forbiddenKeysIn, stockOf } from "@/lib/contracts.js";

vi.mock("server-only", () => ({}));

const HOSTS = ["closet-nepal.test", "tana-bana.test"];

describe("stockOf", () => {
  it.each([
    [0, 0, "out_of_stock"],
    [-3, 0, "out_of_stock"],
    [1, 1, "low_stock"],
    [3, 3, "low_stock"],
    [4, 4, "in_stock"],
    [25, AVAILABLE_CAP, "in_stock"],
    [Number.NaN, 0, "out_of_stock"],
    [2.9, 2, "low_stock"],
  ])("%s → %s %s", (raw, available, status) => {
    expect(stockOf(raw)).toEqual({ available, status });
  });
});

describe("fixtures driver", () => {
  it.each(HOSTS)("%s: every piece is a well-formed, leak-free DTO", async (host) => {
    const slugs = await fixturesDriver.listPieceSlugs(host);
    expect(slugs.length).toBeGreaterThan(0);
    for (const slug of slugs) {
      const piece = await fixturesDriver.getPiece(host, slug);
      expect(piece, slug).not.toBeNull();
      if (!piece) continue;
      expect(forbiddenKeysIn(piece)).toEqual([]);
      expect(piece.taxInclusive).toBe(true);
      expect(piece.price).toMatch(/^\d+\.\d{2}$/);
      for (const v of piece.variants) {
        expect(v.available).toBeLessThanOrEqual(AVAILABLE_CAP);
        expect(piece.sizes.some((s) => s.code === v.size), `${v.id} size`).toBe(true);
        expect(piece.colours.some((c) => c.code === v.colour), `${v.id} colour`).toBe(true);
      }
    }
  });

  it("caps raw stock of 25 at 10", async () => {
    const piece = await fixturesDriver.getPiece("closet-nepal.test", "boxy-tee");
    expect(piece?.variants.find((v) => v.id === "kd-v-001-l")).toMatchObject({ available: 10, status: "in_stock" });
  });

  it("collections reference real pieces", async () => {
    for (const host of HOSTS) {
      for (const ref of await fixturesDriver.listCollections(host)) {
        const col = await fixturesDriver.getCollection(host, ref.slug);
        expect(col?.pieces.length).toBe(ref.count);
      }
    }
  });

  it("returns null for unknown hosts and slugs, never another store's data", async () => {
    expect(await fixturesDriver.getPiece("closet-nepal.test", "pashmina-shawl")).toBeNull();
    expect(await fixturesDriver.getPiece("unknown.test", "boxy-tee")).toBeNull();
    expect(await fixturesDriver.getStock("closet-nepal.test", "nope")).toBeNull();
    expect(await fixturesDriver.listCollections("unknown.test")).toEqual([]);
  });

  it("stock carries price and status per variant", async () => {
    const stock = await fixturesDriver.getStock("tana-bana.test", "dhaka-kurta-set");
    expect(stock?.variants["tb-v-001-l"]).toEqual({ available: 0, status: "out_of_stock", price: "8900.00" });
  });
});

describe("forbiddenKeysIn", () => {
  it("finds leaks at any depth", () => {
    expect(forbiddenKeysIn({ a: [{ b: { cost_price: "1" } }], on_hand: 3 })).toEqual(["$.a[0].b.cost_price", "$.on_hand"]);
  });
});
