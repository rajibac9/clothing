// Uploaded photos on the store's own address, the signed refresh, and what search engines see (ADR 0025).
import { describe, expect, it, vi } from "vitest";
import kalo from "@/worlds/fixtures/closet-nepal.json" with { type: "json" };

vi.mock("server-only", () => ({}));
const { mediaAllowed, serveMedia } = await import("@/lib/media-proxy.js");
const { sign, verifyRevalidate } = await import("@/lib/revalidate.js");
const { iconSvg, pieceLd, robotsTxt, shopLd, sitemapXml } = await import("@/lib/seo.js");
const { imgSources, sized } = await import("@/ui/img.js");
const { fixturesDriver } = await import("@/lib/backend/fixtures/index.js");

const ENV = { MEDIA_ORIGIN: "http://erp.test", ERP_TENANT_ID: "t1" };
const world = /** @type {import("@/worlds/schema.js").World} */ (/** @type {unknown} */ ({ ...kalo, demo: false }));

describe("media proxy", () => {
  it("serves only this tenant's files, and nothing that climbs", () => {
    expect(mediaAllowed(["tenant", "t1", "ab12.webp"], "t1")).toBe(true);
    expect(mediaAllowed(["tenant", "t2", "ab12.webp"], "t1")).toBe(false);
    expect(mediaAllowed(["tenant", "t1"], "t1")).toBe(false);
    for (const bad of [[], ["..", "x"], ["tenant", "t1", "..", "t2", "a.jpg"], ["a/b"], ["%2e%2e"], [".env"]]) expect(mediaAllowed(bad, "t1")).toBe(false);
  });

  it("streams an image with a year's cache, and passes a range through for clips", async () => {
    /** @type {any} */ let seen;
    const upstream = async (/** @type {any} */ url, /** @type {any} */ init) => {
      seen = { url: String(url), range: init.headers.get("range"), redirect: init.redirect };
      return new Response("abc", { status: 206, headers: { "content-type": "video/mp4", "content-range": "bytes 0-2/9", "set-cookie": "s=1", server: "django" } });
    };
    const res = await serveMedia(new Request("http://x/", { headers: { range: "bytes=0-2", cookie: "secret" } }), ["tenant", "t1", "a.mp4"], ENV, /** @type {any} */ (upstream));
    expect(seen).toEqual({ url: "http://erp.test/media/tenant/t1/a.mp4", range: "bytes=0-2", redirect: "error" });
    expect(res.status).toBe(206);
    expect(res.headers.get("cache-control")).toContain("immutable");
    expect(res.headers.get("content-range")).toBe("bytes 0-2/9");
    expect(res.headers.get("set-cookie")).toBeNull();
    expect(res.headers.get("server")).toBeNull();
  });

  it.each([
    ["an SVG or a page", async () => new Response("<svg/>", { headers: { "content-type": "image/svg+xml" } }), 404],
    ["a missing file", async () => new Response("", { status: 404 }), 404],
    ["a broken backend", async () => new Response("", { status: 500 }), 502],
    ["no backend", async () => Promise.reject(new TypeError("fetch failed")), 502],
  ])("%s → a plain refusal, never cached for long", async (_what, upstream, status) => {
    const res = await serveMedia(new Request("http://x/"), ["tenant", "t1", "a.png"], ENV, /** @type {any} */ (upstream));
    expect(res.status).toBe(status);
    expect(res.headers.get("cache-control")).not.toContain("immutable");
    expect(await res.text()).toBe("");
  });

  it("is a 404 for the fixtures, which have no media origin", async () => {
    expect((await serveMedia(new Request("http://x/"), ["a.png"], {})).status).toBe(404);
  });
});

describe("photo sizes", () => {
  it("resizes uploads and leaves the fixtures' own files alone", () => {
    expect(sized("/assets/a.webp", 400)).toBe("/assets/a.webp");
    expect(imgSources("/assets/a.webp", "50vw")).toEqual({ src: "/assets/a.webp" });
    const s = imgSources("/media/tenant/t1/a.jpg", "50vw");
    expect(s.src).toBe("/_next/image?url=%2Fmedia%2Ftenant%2Ft1%2Fa.jpg&w=900&q=75");
    expect(s.srcSet?.split(", ")).toHaveLength(5);
    expect(s.sizes).toBe("50vw");
  });
});

describe("signed refresh", () => {
  const secret = "s".repeat(32);
  const now = 1_800_000_000_000;
  const ts = String(now / 1000);
  const body = JSON.stringify({ tags: ["piece:boxy-tee", "collections"] });
  const good = { secret, signature: `sha256=${sign(secret, ts, body)}`, timestamp: ts, body, now };

  it("accepts a fresh, signed list of tags", () => expect(verifyRevalidate(good)).toEqual({ ok: true, tags: ["piece:boxy-tee", "collections"] }));
  it.each([
    ["not set up", { secret: undefined }, 404],
    ["no signature", { signature: null }, 401],
    ["another secret", { signature: `sha256=${sign("x".repeat(32), ts, body)}` }, 401],
    ["a changed body", { body: body.replace("boxy", "other") }, 401],
    ["an old one replayed", { now: now + 301_000 }, 401],
    ["a nonsense time", { timestamp: "soon" }, 401],
  ])("refuses %s", (_w, change, status) => expect(verifyRevalidate({ ...good, ...change })).toMatchObject({ ok: false, status }));
  it("refuses tags that name another store", () => {
    const b = JSON.stringify({ tags: ["other.com.np:world"] });
    expect(verifyRevalidate({ ...good, body: b, signature: `sha256=${sign(secret, ts, b)}` })).toMatchObject({ ok: false, status: 400 });
  });
});

describe("search and sharing", () => {
  it("a piece says its price, stock and photo", async () => {
    const piece = /** @type {NonNullable<Awaited<ReturnType<typeof fixturesDriver.getPiece>>>} */ (await fixturesDriver.getPiece("closet-nepal.test", "boxy-tee"));
    const ld = pieceLd(piece, world);
    expect(ld.offers).toMatchObject({ price: "2450.00", priceCurrency: "NPR", availability: "https://schema.org/InStock", url: "https://closet-nepal.test/piece/boxy-tee" });
    const gone = { ...piece, preorder: false, variants: piece.variants.map((v) => ({ ...v, status: /** @type {const} */ ("out_of_stock") })) };
    expect(pieceLd(gone, world).offers.availability).toContain("OutOfStock");
  });
  it("the shop says where it is and when it is open", () => {
    expect(shopLd(world)[0]).toMatchObject({ "@type": "ClothingStore", address: { addressCountry: "NP" } });
    expect(shopLd(world)[0].openingHours[0]).toMatch(/^[A-Z][a-z] \d\d:\d\d-\d\d:\d\d$/);
  });
  it("robots, sitemap and icon are per store; a demo stays out of search", () => {
    expect(robotsTxt(world)).toContain("Sitemap: https://closet-nepal.test/sitemap.xml");
    expect(robotsTxt({ ...world, demo: true })).toBe("User-agent: *\nDisallow: /\n");
    expect(sitemapXml("a.test", ["/", "/piece/a&b"])).toContain("<loc>https://a.test/piece/a&#38;b</loc>");
    expect(iconSvg(world)).toContain(`d="${world.brand.mark}"`); // the shop's own mark (ADR 0043)
    expect(iconSvg({ ...world, brand: { name: "Closet Nepal" } })).toContain(">C</text>"); // or its letter
    expect(iconSvg({ ...world, brand: { name: "<b>" } })).not.toContain("><</text>");
  });
});
