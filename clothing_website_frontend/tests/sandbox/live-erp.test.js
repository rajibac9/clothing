/**
 * The erp driver against the real Django backend (scripts/sandbox/up.mjs).
 * The owner's changes go through the ERP's own staff API, so this proves the
 * whole path: what an owner clicks → what a shopper sees.
 */
import { existsSync, readFileSync } from "node:fs";
import { beforeAll, describe, expect, it, vi } from "vitest";

vi.mock("server-only", () => ({}));
const { createErpDriver } = await import("@/lib/backend/erp/index.js");
const { serveMedia } = await import("@/lib/media-proxy.js");
const { forbiddenKeysIn } = await import("@/lib/contracts.js");
const { stands } = await import("@/lib/garment-kind.js");
const { validateWorld } = await import("@/worlds/schema.js");
const { fixturesDriver } = await import("@/lib/backend/fixtures/index.js");

if (!existsSync(".sandbox/erp.env")) throw new Error("Start the backend first: npm run sandbox");
const env = Object.fromEntries(readFileSync(".sandbox/erp.env", "utf8").split("\n").filter(Boolean).map((l) => [l.slice(0, l.indexOf("=")), l.slice(l.indexOf("=") + 1)]));
const secrets = JSON.parse(readFileSync(".sandbox/secrets.json", "utf8"));
const HOST = env.STORE_HOSTS;
const driver = createErpDriver(env);

let token = "";
/** @param {string} path @param {{ method?: string, body?: unknown }} [init] as the shop's owner */
async function owner(path, { method = "GET", body } = {}) {
  const res = await fetch(`${env.DJANGO_API_BASE_URL}/${path}`, {
    method,
    headers: { "Content-Type": "application/json", "X-Tenant-ID": env.ERP_TENANT_ID, ...(token ? { Authorization: `Bearer ${token}` } : {}) },
    body: body ? JSON.stringify(body) : undefined,
  });
  const json = await res.json();
  if (!res.ok) throw new Error(`${method} ${path}: ${res.status} ${JSON.stringify(json).slice(0, 300)}`);
  return json.data ?? json;
}

beforeAll(async () => {
  token = (await owner("auth/login/", { method: "POST", body: { email: "owner@closet-nepal.test", password: secrets.owner } })).access;
});

/** @param {string} slug */
const piece = async (slug) => /** @type {NonNullable<Awaited<ReturnType<typeof driver.getPiece>>>} */ (await driver.getPiece(HOST, slug));

describe("the shop, from the real ERP", () => {
  it("is a valid store with its own shops and hours", async () => {
    const { errors, world } = validateWorld(await driver.fetchWorld(HOST));
    expect(errors).toEqual([]);
    expect(world?.commerce).toEqual({ enabled: true, vat: true });
    expect(world?.locations.length).toBeGreaterThan(0);
  });

  it("shows every piece an owner published properly, and says why the rest are hidden", async () => {
    const slugs = await driver.listPieceSlugs(HOST);
    const wanted = await fixturesDriver.listPieceSlugs(HOST);
    expect([...slugs].sort()).toEqual([...wanted, "rani-pink"].sort());
    const hidden = Object.fromEntries(((await driver.catalogueHealth?.(HOST))?.hidden ?? []).map((h) => [h.slug, h.reason]));
    expect(hidden).toEqual({
      "unpublished-tee": expect.stringContaining("switched off"),
      "no-vat-tee": expect.stringContaining("does not include VAT"),
      "sizeless-tee": expect.stringContaining("no sizes"),
    });
  });

  it("every listed piece opens, matches what was entered, and leaks nothing", async () => {
    const slugs = await driver.listPieceSlugs(HOST);
    const pieces = await Promise.all(slugs.map(piece));
    expect(pieces.every(Boolean)).toBe(true);
    expect(forbiddenKeysIn(pieces)).toEqual([]);
    expect(JSON.stringify(pieces)).not.toMatch(/Back room|Shop floor|127\.0\.0\.1/);
    for (const p of pieces) {
      const was = await fixturesDriver.getPiece(HOST, p.slug);
      if (!was) continue;
      expect([p.slug, p.name, p.price, p.compareAt, Boolean(p.cutout), Boolean(p.cutout?.back)]).toEqual([was.slug, was.name, was.price, was.compareAt, Boolean(was.cutout), Boolean(was.cutout?.back)]);
      expect(p.sizes.map((s) => s.label), p.slug).toEqual(was.sizes.map((s) => s.label));
      expect(p.images.some((i) => /shadow/i.test(i.alt)), p.slug).toBe(false);
    }
  });

  it("shoes, bags and hats stand, and nothing else does (ADR 0030, 0031)", async () => {
    const all = /** @type {NonNullable<typeof driver.listPieces>} */ (driver.listPieces);
    const standing = (await all(HOST)).filter(stands).map((p) => p.slug).sort();
    const wanted = (await fixturesDriver.listPieces?.(HOST) ?? []).filter(stands).map((p) => p.slug).sort();
    expect(standing).toEqual(wanted);
    expect(standing).toHaveLength(15);
    expect((await driver.getCollection(HOST, "footwear"))?.pieces).toHaveLength(7);
  });

  it("an owner who only filled in the ERP's product form still gets a proper page", async () => {
    const p = await piece("rani-pink");
    expect(p.price).toBe("3450.50");
    expect(p.collection?.name).toMatch(/Kurtis/);
    expect(p.notes).toMatchObject({ plinth: "Block printed by hand in Bagru.", about: "Falls below the knee.\nSide slits & pockets.", fabric: { composition: "Cotton" }, fit: { profile: "Regular Fit" } });
    expect(p.sizes.map((s) => s.label)).toEqual(["S", "M", "XL"]);
    const womens = await driver.getCollection(HOST, "womens-wear");
    expect(womens?.pieces.map((x) => x.slug)).toContain("rani-pink"); // filed under a sub-category
  });

  it("photos come through the store's own address, and another tenant's don't", async () => {
    const url = /** @type {string} */ ((await piece("satin-bomber")).cutout?.url);
    expect(url).toMatch(/^\/media\/tenant\//);
    const res = await serveMedia(new Request(`http://x${url}`), url.split("/").slice(2), env);
    expect(res.status).toBe(200);
    expect(res.headers.get("content-type")).toBe("image/webp");
    expect((await res.arrayBuffer()).byteLength).toBeGreaterThan(10_000);
    expect((await serveMedia(new Request("http://x/"), ["tenant", "someone-else", "a.webp"], env)).status).toBe(404);
  });
});

describe("what the owner changes, the shopper sees", () => {
  it("photos: files from npm run photos, uploaded with their captions, hang front and back", async () => {
    const p = await piece("rani-pink");
    const had = (await owner(`products/${p.id}/images/`)).length;
    /** @type {number[]} */
    const ids = [];
    /** @param {string} file @param {string} alt as the admin app sends it (its products.ts) */
    const upload = async (file, alt) => {
      const form = new FormData();
      form.append("file", new File([readFileSync(`public/assets/samples/hang/${file}`)], file, { type: "image/webp" }));
      form.append("alt_text", alt);
      const res = await fetch(`${env.DJANGO_API_BASE_URL}/products/${p.id}/images/upload/`, { method: "POST", headers: { "X-Tenant-ID": env.ERP_TENANT_ID, Authorization: `Bearer ${token}` }, body: form });
      expect(res.status).toBe(201);
      ids.push((await res.json()).data.id);
    };
    try {
      await upload("navy-linen-shirt.webp", "cutout: Rani pink");
      await upload("light-oxford-shirt.webp", "cutout-back: Rani pink, back");
      driver.refresh?.();
      const { cutout, images } = await piece("rani-pink");
      expect(cutout?.url).toMatch(/^\/media\/tenant\//);
      expect(cutout?.back).toMatch(/^\/media\/tenant\//);
      expect(cutout?.back).not.toBe(cutout?.url);
      expect(images.map((i) => i.url)).not.toContain(cutout?.back);
    } finally {
      for (const id of ids) await fetch(`${env.DJANGO_API_BASE_URL}/products/${p.id}/images/${id}/`, { method: "DELETE", headers: { "X-Tenant-ID": env.ERP_TENANT_ID, Authorization: `Bearer ${token}` } });
      driver.refresh?.();
    }
    expect((await owner(`products/${p.id}/images/`)).length).toBe(had);
  });

  it("stock: a sale in the shop is live at once; the back room never counts", async () => {
    const p = await piece("rani-pink");
    const m = p.variants.find((v) => v.size === "m");
    const before = (await driver.getStock(HOST, p.slug))?.variants[m?.id ?? ""];
    const [shop] = (await owner("warehouses/?is_default=true")).results.filter((/** @type {any} */ w) => w.is_default);
    const adjust = (/** @type {"in" | "out"} */ direction) =>
      owner("inventory/adjust/", { method: "POST", body: { warehouse_id: shop.id, variant_id: m?.id, quantity: "3", direction, reason: "sandbox test" } });
    await adjust("out");
    const after = (await driver.getStock(HOST, p.slug))?.variants[m?.id ?? ""];
    await adjust("in");
    expect(before).toMatchObject({ available: 5, status: "in_stock" });
    expect(after).toMatchObject({ available: 2, status: "low_stock" });
  });

  it("price: a refresh signal shows the new one straight away", async () => {
    const p = await piece("rani-pink");
    const set = (/** @type {string} */ selling_price) => owner(`products/${p.id}/`, { method: "PATCH", body: { selling_price } });
    await set("2999.00");
    try {
      const collection = async () => (await driver.getCollection(HOST, "womens-wear"))?.pieces.find((x) => x.slug === p.slug)?.price;
      expect(await collection()).toBe("3450.50"); // remembered for a minute…
      driver.refresh?.();
      expect(await collection()).toBe("2999.00"); // …unless told
    } finally {
      await set("3450.50");
      driver.refresh?.();
    }
  });
});
