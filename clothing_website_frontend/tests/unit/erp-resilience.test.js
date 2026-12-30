// The shop stays open when the ERP is slow, down or half-filled (ADR 0025).
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { ERP_ENV, createFakeErp } from "../fixtures/erp-backend.js";

vi.mock("server-only", () => ({}));
const { branchOf, createErpDriver, memo } = await import("@/lib/backend/erp/index.js");
const { lane } = await import("@/lib/backend/erp/http.js");
const { hiddenReason, mapImages, mapPiece, mapVariants, mapWorld, plainText } = await import("@/lib/backend/erp/map.js");
const { validatePieceMeta } = await import("@/lib/backend/erp/meta.js");

const HOST = "closetnepal.com.np";
const MEDIA = ERP_ENV.MEDIA_ORIGIN;

beforeEach(() => vi.spyOn(console, "warn").mockImplementation(() => {}));
afterEach(() => vi.restoreAllMocks());

describe("memo: the last good answer keeps the shop open", () => {
  it("shares one load, refreshes after a minute, and survives a failed refresh", async () => {
    let now = 0;
    let down = false;
    let n = 0;
    const m = memo("x", async () => {
      n++;
      if (down) throw new Error("ERP down");
      return n;
    }, () => now);
    expect(await Promise.all([m.get(), m.get()])).toEqual([1, 1]);
    now = 61_000;
    expect(await m.get()).toBe(2);
    down = true;
    now = 122_000;
    expect(await m.get()).toBe(2); // stale, not broken
    expect(await m.get()).toBe(2);
    expect(n).toBe(3); // and it doesn't hammer a backend that is down
    now = 133_000;
    down = false;
    expect(await m.get()).toBe(4); // back within seconds of the ERP
  });

  it("passes the error on when there was never an answer, and asks again next time", async () => {
    let down = true;
    const m = memo("x", async () => {
      if (down) throw new Error("ERP down");
      return "ok";
    }, () => 0);
    await expect(m.get()).rejects.toThrow("ERP down");
    down = false;
    expect(await m.get()).toBe("ok");
  });

  it("clear() asks again at once, with the old answer still as the fallback", async () => {
    let n = 0;
    const m = memo("x", async () => {
      if (++n === 2) throw new Error("ERP down");
      return n;
    }, () => 0);
    expect(await m.get()).toBe(1);
    m.clear();
    expect(await m.get()).toBe(1);
    expect(n).toBe(2);
  });
});

describe("driver with the ERP down", () => {
  it("serves the catalogue it has, but never guesses stock", async () => {
    const fake = createFakeErp();
    let down = false;
    let now = Date.now();
    /** @type {typeof fetch} */
    const flaky = (...a) => (down ? Promise.reject(new TypeError("fetch failed")) : fake.fetch(...a));
    const driver = createErpDriver(ERP_ENV, { fetch: flaky, now: () => now });
    expect((await driver.getCollection(HOST, "winter-drop"))?.pieces).toHaveLength(1);
    expect(await driver.fetchWorld(HOST)).not.toBeNull();
    const piece = await driver.getPiece(HOST, "boxy-tee");
    down = true;
    now += 61_000;
    expect((await driver.getCollection(HOST, "winter-drop"))?.pieces).toHaveLength(1);
    expect(await driver.fetchWorld(HOST)).toMatchObject({ brand: { name: "Closet Nepal" } });
    expect(await driver.getPiece(HOST, "boxy-tee")).toEqual(piece);
    await expect(driver.getStock(HOST, "boxy-tee")).rejects.toThrow();
  });

  it("shoppers looking at the same piece at once share one stock call; the next one asks again", async () => {
    const fake = createFakeErp();
    const driver = createErpDriver(ERP_ENV, { fetch: fake.fetch });
    const matrixCalls = () => fake.calls.filter((c) => c.includes("/matrix/")).length;
    await Promise.all([driver.getStock(HOST, "boxy-tee"), driver.getStock(HOST, "boxy-tee"), driver.getStock(HOST, "boxy-tee")]);
    expect(matrixCalls()).toBe(1);
    await driver.getStock(HOST, "boxy-tee");
    expect(matrixCalls()).toBe(2);
  });

  it("a page rebuild never floods the ERP", async () => {
    const run = lane(3);
    let busy = 0;
    let most = 0;
    const done = await Promise.all(
      Array.from({ length: 20 }, (_, i) =>
        run(async () => {
          most = Math.max(most, ++busy);
          await new Promise((r) => setTimeout(r, 1));
          busy--;
          if (i === 5) throw new Error("one fails");
          return i;
        }).catch(() => -1),
      ),
    );
    expect(most).toBe(3);
    expect(done).toHaveLength(20);
    expect(done[19]).toBe(19);
  });
});

describe("what owners really enter", () => {
  const row = (/** @type {string} */ image_url, /** @type {string} */ alt_text, sort_order = 0) => ({ image_url, alt_text, sort_order, is_primary: false });
  const settings = { ecommerce: { enabled: true, auto_publish_products: true, require_publish_approval: false }, tax: { tax_enabled: true } };
  const product = {
    id: "p", name: "Rani pink", slug: "rani-pink", status: "active", has_variants: true, tax_inclusive: true, selling_price: "3450.5000", compare_at_price: null,
    short_description: "Block printed by hand.", description: "<p>Below the knee.</p><p>Slits &amp; pockets.</p><script>x</script>",
    attributes: [{ attribute_code: "fabric", value: "Cotton" }, { attribute_code: "fit", value: "Regular Fit" }], images: [], metadata: {},
  };
  const variant = (/** @type {string} */ code, /** @type {string} */ value) => ({
    id: `v-${code}`, sku: code, is_effectively_active: true, effective_selling_price: "3450.5000", effective_compare_at_price: null, available_quantity: "5.0000",
    attributes: [{ attribute_code: "size", option_code: code, option_value: value }],
  });

  it("a cut-out's helper files are never shown as photos", () => {
    const { images, cutout } = mapImages(
      [row("/media/s.webp", "cutout-shadow:", 0), row("/media/x.webp", "cutout-small: tee", 1), row("/media/c.webp", "Cutout: Tee", 2), row("/media/b.webp", "cutout-back: Tee, back", 4), row("/media/f.jpg", "Front", 3)],
      MEDIA, "Tee", validatePieceMeta({}).meta.media,
    );
    expect(images.map((i) => i.url)).toEqual(["/media/f.jpg"]);
    expect(cutout).toMatchObject({ url: "/media/c.webp", alt: "Tee", shadow: "/media/s.webp", back: "/media/b.webp" });
  });

  it("a back without a front is not a cut-out, and no back is null", () => {
    const media = validatePieceMeta({}).meta.media;
    expect(mapImages([row("/media/b.webp", "cutout-back: Tee", 0)], MEDIA, "Tee", media)).toEqual({ images: [], details: [], cutout: null, worn: null });
    expect(mapImages([row("/media/c.webp", "cutout: Tee", 0)], MEDIA, "Tee", media).cutout?.back).toBeNull();
    // somebody wearing it is an ordinary photo too, and the first one stands in the line (ADR 0042)
    const { images: photos, worn } = mapImages([row("/media/w.webp", "worn: Tee, on Asha", 0), row("/media/v.webp", "worn: Tee", 1)], MEDIA, "Tee", media);
    expect([worn?.url, worn?.alt, photos.length]).toEqual(["/media/w.webp", "Tee, on Asha", 2]);
  });

  it("a photo that says its own role needs no caption; an unknown role changes nothing", () => {
    const media = validatePieceMeta({}).meta.media;
    const rows = [["/media/f.webp", "Red jacket", "front"], ["/media/b.webp", "Red jacket", "back"], ["/media/d.webp", "Collar", "detail"], ["/media/p.jpg", "On the wall", "photo"], ["/media/o.jpg", "Other", null]];
    const { images, details, cutout } = mapImages(rows.map(([url, alt, role], i) => ({ ...row(/** @type {string} */ (url), /** @type {string} */ (alt), i), role })), MEDIA, "Red jacket", media);
    expect(cutout).toMatchObject({ url: "/media/f.webp", alt: "Red jacket", back: "/media/b.webp" });
    expect(details).toMatchObject([{ url: "/media/d.webp", caption: "Collar" }]);
    expect(images.map((i) => i.url)).toEqual(["/media/p.jpg", "/media/o.jpg"]);
    expect(mapImages([{ ...row("/media/c.webp", "cutout: Tee", 0), role: "" }], MEDIA, "Tee", media).cutout?.url).toBe("/media/c.webp");
  });

  it("a product with no sizes stays off the site, and the report says why", () => {
    expect(hiddenReason({ ...product, has_variants: false }, settings, validatePieceMeta({}).meta)).toMatch(/no sizes/);
  });

  it("falls back to the ERP's own product form, as plain text", () => {
    const { piece } = mapPiece({ product, matrix: { variants: [variant("m", "M")], axes: [] }, variantRows: [], category: null, mediaOrigin: MEDIA, settings });
    expect(piece?.notes).toMatchObject({
      plinth: "Block printed by hand.", about: "Below the knee.\nSlits & pockets.", fabric: { composition: "Cotton" }, fit: { profile: "Regular Fit" },
    });
    expect(piece?.seo.description).toBe("Block printed by hand.");
    expect(piece?.price).toBe("3450.50");
  });

  it("plainText cuts long text at a word", () => {
    expect(plainText("one two three", 9)).toBe("one two…");
    expect(plainText("  ", 9)).toBeNull();
  });

  it("sizes read smallest first, whatever order the SKUs are in", () => {
    const codes = [["l", "L"], ["m", "M"], ["s", "S"], ["xl", "XL"]];
    const m = { variants: codes.map(([c, v]) => variant(c, v)), axes: [{ code: "size", options: codes.map(([code, value]) => ({ code, value, sort_order: 0 })) }] };
    const out = mapVariants(m, []);
    expect(out.sizes.map((s) => s.label)).toEqual(["S", "M", "L", "XL"]);
    expect(out.variants.map((v) => v.size)).toEqual(["s", "m", "l", "xl"]);
    const waist = ["34", "8", "30"];
    const w = mapVariants({ variants: waist.map((x) => variant(x, x)), axes: [{ code: "size", options: waist.map((x) => ({ code: x, value: x })) }] }, []);
    expect(w.sizes.map((s) => s.label)).toEqual(["8", "30", "34"]);
  });

  it("a shoe size added later doesn't land after all the others; words keep the owner's order", () => {
    /** @param {[string, number][]} given */
    const order = (given) =>
      mapVariants({ variants: given.map(([x]) => variant(x, x)), axes: [{ code: "size", options: given.map(([x, sort_order]) => ({ code: x, value: x, sort_order })) }] }, []).sizes.map((s) => s.label);
    expect(order([["37", 10], ["39", 20], ["36", 90], ["38", 90], ["40", 90]])).toEqual(["36", "37", "38", "39", "40"]);
    expect(order([["9", 10], ["8.5", 20], ["10", 5]])).toEqual(["8.5", "9", "10"]);
    expect(order([["M", 10], ["XXL", 20], ["S", 90]])).toEqual(["S", "M", "XXL"]);
    expect(order([["Tall", 10], ["Petite", 20], ["M", 5]])).toEqual(["M", "Tall", "Petite"]);
  });

  it("a parent category shows what is filed under its children, and a loop can't hang it", () => {
    const cats = [{ id: "a", parent_id: null }, { id: "b", parent_id: "a" }, { id: "c", parent_id: "b" }, { id: "d", parent_id: null }];
    expect([...branchOf(cats, "a")].sort()).toEqual(["a", "b", "c"]);
    expect([...branchOf([{ id: "a", parent_id: "b" }, { id: "b", parent_id: "a" }], "a")]).toHaveLength(2);
  });

  it("a shop that charges no VAT doesn't claim it; a stray shop photo URL is dropped", () => {
    const branches = [{ code: "A", name: "A", is_active: true, is_default: true, address_line_1: "x", city: "y" }];
    const tenant = { settings: { fashion_space: { hours: { A: {} }, locations: { A: { shop_front_photo: "https://evil.example/x.jpg" } } } } };
    const w = /** @type {any} */ (mapWorld({ host: HOST, tenant, business: null, settingsBusiness: null, ecommerce: { enabled: true }, tax: { tax_enabled: false }, branches, mediaOrigin: MEDIA }));
    expect(w.commerce).toEqual({ enabled: true, vat: false });
    expect(w.locations[0].shopFrontPhoto).toBeNull();
  });
});
