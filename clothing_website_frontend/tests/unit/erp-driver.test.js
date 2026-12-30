import { describe, expect, it, vi } from "vitest";
import { ERP_ENV, MEDIA, createFakeErp } from "../fixtures/erp-backend.js";

vi.mock("server-only", () => ({}));

const { createErpDriver } = await import("@/lib/backend/erp/index.js");
const { createClient, jwtExpiry, unwrap } = await import("@/lib/backend/erp/http.js");
const { dec2, mediaUrl } = await import("@/lib/backend/erp/map.js");
const { validatePieceMeta } = await import("@/lib/backend/erp/meta.js");
const { fixturesDriver } = await import("@/lib/backend/fixtures/index.js");
const { forbiddenKeysIn } = await import("@/lib/contracts.js");
const { validateWorld } = await import("@/worlds/schema.js");

const HOST = "closetnepal.com.np";

/** @param {Parameters<typeof createFakeErp>[0]} [opts] */
function setup(opts) {
  const fake = createFakeErp(opts);
  const driver = createErpDriver(ERP_ENV, { fetch: fake.fetch });
  return { fake, driver };
}

describe("erp http client", () => {
  it("unwraps single objects but leaves paginated lists and arrays raw", () => {
    expect(unwrap({ success: true, message: "", data: { a: 1 } })).toEqual({ a: 1 });
    expect(unwrap({ count: 1, next: null, results: [1] })).toEqual({ count: 1, next: null, results: [1] });
    expect(unwrap([1, 2])).toEqual([1, 2]);
  });

  it("reads JWT expiry", () => {
    const fake = createFakeErp();
    fake.setTokenExp(2_000_000_000);
    expect(jwtExpiry("a.eyJleHAiOjJ9.c")).toBe(2000);
    expect(jwtExpiry("garbage")).toBeNull();
  });

  it("logs in once for concurrent requests (single flight)", async () => {
    const fake = createFakeErp();
    const client = createClient({ baseUrl: ERP_ENV.DJANGO_API_BASE_URL, email: "e", password: "p", tenantId: ERP_ENV.ERP_TENANT_ID, fetch: fake.fetch });
    await Promise.all([client.get("settings/tax/"), client.get("settings/ecommerce/"), client.get("business/")]);
    expect(fake.logins).toBe(1);
  });

  it("re-logs in a minute before expiry, and once after a 401", async () => {
    const fake = createFakeErp();
    let now = Date.now();
    fake.setTokenExp(Math.floor(now / 1000) + 900);
    const client = createClient({
      baseUrl: ERP_ENV.DJANGO_API_BASE_URL, email: "e", password: "p", tenantId: ERP_ENV.ERP_TENANT_ID, fetch: fake.fetch, now: () => now,
    });
    await client.get("settings/tax/");
    now += 13 * 60_000;
    await client.get("settings/tax/");
    expect(fake.logins).toBe(1);
    now += 60_000 + 1; // inside the 60 s margin
    fake.setTokenExp(Math.floor(now / 1000) + 900);
    await client.get("settings/tax/");
    expect(fake.logins).toBe(2);
    fake.expireNextRequest();
    await client.get("settings/tax/");
    expect(fake.logins).toBe(3);
  });

  it("walks every page via `next`", async () => {
    const fake = createFakeErp();
    const client = createClient({ baseUrl: ERP_ENV.DJANGO_API_BASE_URL, email: "e", password: "p", tenantId: ERP_ENV.ERP_TENANT_ID, fetch: fake.fetch });
    const all = await client.getAll("products/", { status: "active" });
    expect(all.map((p) => p.slug)).toEqual(["boxy-tee", "unpublished-hoodie", "no-vat-jacket"]);
  });

  it("refuses to follow a `next` link to another origin", async () => {
    /** @type {typeof fetch} */
    const evil = async (input) =>
      String(input).includes("login")
        ? Response.json({ success: true, data: { access: "a.e30.c" } })
        : Response.json({ count: 2, next: "http://evil.test/api/v1/products/?page=2", previous: null, results: [{}] });
    const client = createClient({ baseUrl: ERP_ENV.DJANGO_API_BASE_URL, email: "e", password: "p", tenantId: "t", fetch: evil });
    await expect(client.getAll("products/")).rejects.toThrow(/foreign origin/);
  });
});

describe("erp mapping helpers", () => {
  it.each([
    ["1500.0000", "1500.00"],
    ["1500.5000", "1500.50"],
    ["0001500", "1500.00"],
    ["1500.1250", null],
    ["-5.00", null],
    [null, null],
  ])("dec2(%s) → %s", (input, out) => expect(dec2(input)).toBe(out));

  it("allows only MEDIA_ORIGIN images", () => {
    expect(mediaUrl("/media/a.jpg", MEDIA)).toBe("/media/a.jpg");
    expect(mediaUrl(`${MEDIA}/media/a.jpg`, MEDIA)).toBe("/media/a.jpg");
    expect(mediaUrl("https://evil.example/a.jpg", MEDIA)).toBeNull();
    expect(mediaUrl("//evil.example/a.jpg", MEDIA)).toBeNull();
    expect(mediaUrl(null, MEDIA)).toBeNull();
  });

  it("validatePieceMeta: only literal true publishes; bad fields are dropped and reported", () => {
    const { meta, problems } = validatePieceMeta({ storefront: { published: "yes", fabric: { gsm: "heavy" }, media: { light_side: "top", cutout_url: "javascript:x" } } });
    expect(meta.published).toBe(false);
    expect(meta.fabric?.gsm).toBeNull();
    expect(meta.media.lightSide).toBeNull();
    expect(meta.media.cutoutUrl).toBeNull();
    expect(problems).toHaveLength(3);
  });
});

describe("erp driver", () => {
  it("maps a piece field by field with nothing forbidden in it", async () => {
    const { driver } = setup();
    const piece = await driver.getPiece(HOST, "boxy-tee");
    expect(piece).not.toBeNull();
    expect(forbiddenKeysIn(piece)).toEqual([]);
    expect(JSON.stringify(piece)).not.toMatch(/900\.00|Balaju|godown|on_hand|reserved/i);
    expect(piece).toMatchObject({
      name: "Boxy tee",
      nameNe: "बक्सी टी",
      price: "2450.00",
      taxInclusive: true,
      collection: { slug: "winter-drop", name: "Winter drop" },
      sizes: [{ code: "s", label: "S" }, { code: "m", label: "M" }, { code: "l", label: "L" }, { code: "xl", label: "XL" }],
      colours: [{ code: "blk", name: "Kalo", hex: "#1b1b1d" }],
    });
  });

  it("uses available (on hand − reserved), caps at 10, and drops inactive variants", async () => {
    const { driver } = setup();
    const piece = await driver.getPiece(HOST, "boxy-tee");
    const byId = Object.fromEntries((piece?.variants ?? []).map((v) => [v.id, [v.available, v.status]]));
    expect(byId).toEqual({
      "v-s": [6, "in_stock"],
      "v-m": [0, "out_of_stock"], // on hand 1, reserved 1
      "v-l": [10, "in_stock"], // 25 available, capped
      "v-xl": [2, "low_stock"],
    });
  });

  it("pins the matrix to the default non-transit warehouse", async () => {
    const { driver, fake } = setup();
    await driver.getStock(HOST, "boxy-tee");
    const matrixCalls = fake.calls.filter((c) => c.includes("/matrix/"));
    expect(matrixCalls).toHaveLength(1);
    expect(matrixCalls[0]).toContain(`warehouse=${fake.ids.WH_SHOP}`);
  });

  it("splits images by convention and drops off-origin and private ones", async () => {
    const { driver } = setup();
    const piece = await driver.getPiece(HOST, "boxy-tee");
    expect(piece?.images.map((i) => i.url)).toEqual(["/media/t/1/tee.jpg"]);
    expect(piece?.cutout).toMatchObject({ url: "/media/t/1/tee-cut.webp", alt: "Boxy tee on a hanger", lightSide: "left", hookTipY: 0.04 });
    expect(piece?.details).toMatchObject([{ url: "/media/t/1/hem.jpg", caption: "Hem, twin needle" }]);
  });

  it("hides unpublished and non-tax-inclusive products, and says why", async () => {
    const { driver } = setup();
    expect(await driver.listPieceSlugs(HOST)).toEqual(["boxy-tee"]);
    expect(await driver.getPiece(HOST, "unpublished-hoodie")).toBeNull();
    const health = await driver.catalogueHealth?.(HOST);
    expect(health?.hidden).toEqual([
      { slug: "unpublished-hoodie", reason: '"Show on the website" is switched off.' },
      { slug: "no-vat-jacket", reason: "Its price does not include VAT." },
    ]);
  });

  it("auto-publish shows unpublished products; tax disabled shows non-inclusive ones", async () => {
    const { driver } = setup({ ecommerce: { auto_publish_products: true }, tax: { tax_enabled: false } });
    expect(await driver.listPieceSlugs(HOST)).toEqual(["boxy-tee", "unpublished-hoodie", "no-vat-jacket"]);
  });

  it("builds a world that passes validateWorld, with only branches that have hours", async () => {
    const { driver } = setup();
    const result = validateWorld(await driver.fetchWorld(HOST));
    expect(result.errors).toEqual([]);
    expect(result.world?.locations.map((l) => l.code)).toEqual(["JHM"]);
    expect(result.world?.legal).toEqual({ name: "Closet Nepal Pvt. Ltd.", pan: "601234567", docscpNo: null });
    expect(result.world?.locations[0].mapUrl).toMatch(/^https:\/\/www\.google\.com\/maps\/dir\/\?api=1&destination=27\.6789/);
  });

  it("never guesses missing owner data: no frontage → invalid world", async () => {
    const { driver } = setup({
      tenantSettings: { fashion_space: { archetype: "streetwear", hours: { JHM: { sun: [], mon: [], tue: [], wed: [], thu: [], fri: [], sat: [] } } } },
    });
    const result = validateWorld(await driver.fetchWorld(HOST));
    expect(result.ok).toBe(false);
    expect(result.errors.join("\n")).toMatch(/frontage/);
    expect(result.errors.join("\n")).toMatch(/tokens/);
  });

  it("serves nothing for a host outside STORE_HOSTS", async () => {
    const { driver, fake } = setup();
    expect(await driver.fetchWorld("other.com.np")).toBeNull();
    expect(await driver.getPiece("other.com.np", "boxy-tee")).toBeNull();
    expect(fake.calls).toEqual([]);
  });

  it("refuses to start without its env", () => {
    expect(() => createErpDriver({ ...ERP_ENV, ERP_TENANT_ID: "" })).toThrow(/ERP_TENANT_ID/);
  });
});

const MAPS = [/^\$\.variants$/, /\.rows\[0\]$/];

/** Optional in contracts.js, so a driver may leave them out. */
const OPTIONAL = new Set(["caption", "small", "shadow"]);

/**
 * Structural shape: keys and value kinds, where null matches anything and an
 * empty array matches any array (fixtures have no photos yet). Paths in MAPS
 * are records keyed by data (variant ids, chart columns): only their value
 * shapes are compared.
 * @param {unknown} a
 * @param {unknown} b
 * @param {string} path
 * @returns {string[]}
 */
function shapeDiff(a, b, path = "$") {
  if (a === null || b === null) return [];
  if (MAPS.some((re) => re.test(path)) && typeof a === "object" && typeof b === "object") {
    const va = Object.values(/** @type {object} */ (a))[0];
    const vb = Object.values(/** @type {object} */ (b))[0];
    return va === undefined || vb === undefined ? [] : shapeDiff(va, vb, `${path}{*}`);
  }
  if (Array.isArray(a) || Array.isArray(b)) {
    if (!Array.isArray(a) || !Array.isArray(b)) return [`${path}: array vs ${typeof (Array.isArray(a) ? b : a)}`];
    return a.length && b.length ? shapeDiff(a[0], b[0], `${path}[0]`) : [];
  }
  if (typeof a !== typeof b) return [`${path}: ${typeof a} vs ${typeof b}`];
  if (typeof a !== "object") return [];
  const ka = Object.keys(/** @type {object} */ (a)).sort();
  const kb = Object.keys(/** @type {object} */ (b)).sort();
  const missing = [...ka.filter((k) => !kb.includes(k)), ...kb.filter((k) => !ka.includes(k))].filter((k) => !OPTIONAL.has(k)).map((k) => `${path}.${k}: only on one side`);
  const shared = ka.filter((k) => kb.includes(k));
  return [...missing, ...shared.flatMap((k) => shapeDiff(/** @type {any} */ (a)[k], /** @type {any} */ (b)[k], `${path}.${k}`))];
}

describe("parity: fixtures and erp produce the same DTO shapes", () => {
  it("piece", async () => {
    const { driver } = setup();
    const erp = await driver.getPiece(HOST, "boxy-tee");
    const fixture = await fixturesDriver.getPiece("closet-nepal.test", "boxy-tee");
    expect(shapeDiff(erp, fixture)).toEqual([]);
  });

  it("collection and stock", async () => {
    const { driver } = setup();
    expect(shapeDiff(await driver.getCollection(HOST, "winter-drop"), await fixturesDriver.getCollection("closet-nepal.test", "winter-drop"))).toEqual([]);
    expect(shapeDiff(await driver.getStock(HOST, "boxy-tee"), await fixturesDriver.getStock("closet-nepal.test", "boxy-tee"))).toEqual([]);
    expect(shapeDiff(await driver.listCollections(HOST), await fixturesDriver.listCollections("closet-nepal.test"))).toEqual([]);
  });
});
