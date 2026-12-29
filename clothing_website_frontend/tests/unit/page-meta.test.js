// Titles, descriptions, share cards and structured data come from the shop's own data (ADR 0032).
import { describe as group, expect, it, vi } from "vitest";
import kalo from "@/worlds/fixtures/closet-nepal.json" with { type: "json" };

vi.mock("server-only", () => ({}));
const { collectionMeta, describe, homeMeta, pieceMeta, visitMeta } = await import("@/lib/page-meta.js");
const { collectionLd, crumbsLd, pieceLd, robotsTxt, siteLd, sitemapXml } = await import("@/lib/seo.js");
const { fixturesDriver } = await import("@/lib/backend/fixtures/index.js");
const { devCleanScript } = await import("@/lib/dev-clean.js");

const HOST = "closet-nepal.test";
const world = /** @type {import("@/worlds/schema.js").World} */ (/** @type {unknown} */ ({ ...kalo, demo: false }));
const bare = { ...world, delivery: undefined };
const shoe = /** @type {import("@/lib/contracts.js").PieceDTO} */ (await fixturesDriver.getPiece(HOST, "royal-high-top"));
const shoes = /** @type {import("@/lib/contracts.js").CollectionDTO} */ (await fixturesDriver.getCollection(HOST, "sports-shoes"));

group("what a search result shows", () => {
  it("home says what it sells and where", () => {
    const m = homeMeta(world, ["Jackets", "Shirts", "Shoes"], null);
    expect(m.title).toEqual({ absolute: "Closet Nepal · Clothes shop in Lalitpur" });
    expect(m.description).toBe("Jackets, shirts and shoes from Closet Nepal, Lalitpur. Order online. Cash on delivery in Kathmandu Valley.");
  });
  it("a piece says its price and sizes; the owner's words come first", () => {
    expect(pieceMeta(world, shoe).description).toBe("White leather, black overlays and a royal blue toe. NPR 13,500, sizes 40 to 46. Cash on delivery in Kathmandu Valley.");
    const own = { ...shoe, seo: { ...shoe.seo, title: "Blue high-tops", description: "Our own line." } };
    expect(pieceMeta(world, own).title).toEqual({ absolute: "Blue high-tops · Closet Nepal" });
    expect(pieceMeta(world, own).description).toMatch(/^Our own line\./);
  });
  it("a collection says how many and from what price, and shares a photo", () => {
    const m = collectionMeta(world, shoes);
    expect(m.description).toContain("7 pieces from NPR 6,900 at Closet Nepal, Lalitpur.");
    expect(m.twitter).toMatchObject({ card: "summary_large_image" });
    expect(collectionMeta(world, { ...shoes, description: null, image: null, pieces: [] }).description).toMatch(/^Sports shoes at Closet Nepal, Lalitpur\./);
  });
  it("cash on delivery is never claimed for a shop that doesn't offer it", () => {
    for (const m of [homeMeta(bare, [], null), pieceMeta(bare, shoe), collectionMeta(bare, shoes), visitMeta(bare)]) expect(m.description).not.toMatch(/cash|delivery/i);
  });
  it("whole sentences, as many as fit", () => {
    expect(describe(["One.", null, "x".repeat(200), "Two."])).toBe("One. Two.");
    expect(describe([])).toBe("");
  });
});

group("structured data", () => {
  it("a piece carries the delivery fees, days and return window its page shows", () => {
    const { offers, size } = pieceLd(shoe, world);
    expect(size).toContain("42");
    expect(offers.shippingDetails[0].shippingRate).toBeUndefined(); // the area decides it: no one price to claim
    const flat = { ...world, delivery: { zones: (world.delivery?.zones ?? []).map((z) => ({ ...z, byArea: false })) } };
    expect(pieceLd(shoe, flat).offers.shippingDetails[0]).toMatchObject({ shippingRate: { value: "100.00", currency: "NPR" }, deliveryTime: { transitTime: { minValue: 1, maxValue: 2 } } });
    expect(offers.hasMerchantReturnPolicy.merchantReturnDays).toBe(7);
    expect(pieceLd(shoe, bare).offers.shippingDetails).toEqual([]);
  });
  it("home names the site and its shops; a collection lists its pieces; breadcrumbs start at the door", () => {
    expect(siteLd(world).map((x) => x["@type"])).toEqual(["WebSite", ...world.locations.map(() => "ClothingStore")]);
    expect(collectionLd(shoes, world).mainEntity.itemListElement[0]).toMatchObject({ position: 1, url: "https://closet-nepal.test/piece/royal-high-top" });
    expect(crumbsLd(world, [{ name: "Bag", path: "/x" }]).itemListElement.map((c) => c.item)).toEqual(["https://closet-nepal.test/", "https://closet-nepal.test/x"]);
  });
  it("the sitemap has the photos, and the bag's noindex can be read", () => {
    expect(sitemapXml("a.test", [{ path: "/piece/x", photo: "/_next/image?url=a&w=1" }])).toContain("<image:loc>https://a.test/_next/image?url=a&#38;w=1</image:loc>");
    expect(robotsTxt(world)).not.toContain("/bag");
  });
});

it("the extension wiper is for development only", () => {
  expect(devCleanScript()).toBeNull();
  vi.stubEnv("NODE_ENV", "development");
  expect(devCleanScript()).toContain("bis_");
  vi.unstubAllEnvs();
});
