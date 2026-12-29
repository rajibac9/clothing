/**
 * The storefront driver against the real backend (scripts/sandbox/up.mjs).
 * The erp driver reads the same shop through the staff API and is well proven,
 * so the two must describe every page the same way.
 */
import { existsSync, readFileSync } from "node:fs";
import { parseEnv } from "node:util";
import { describe, expect, it, vi } from "vitest";

vi.mock("server-only", () => ({}));
const { createErpDriver } = await import("@/lib/backend/erp/index.js");
const { createStorefrontDriver } = await import("@/lib/backend/storefront/index.js");
const { forbiddenKeysIn } = await import("@/lib/contracts.js");
const { validateWorld } = await import("@/worlds/schema.js");

if (!existsSync(".sandbox/storefront.env")) throw new Error("Start the backend first: npm run sandbox -- --fresh");
const read = (/** @type {string} */ f) => /** @type {Record<string, string>} */ (parseEnv(readFileSync(f, "utf8")));
const ENV = read(".sandbox/storefront.env");
const erp = createErpDriver(read(".sandbox/erp.env"));
const site = createStorefrontDriver(ENV);
const HOST = ENV.DEV_HOST_OVERRIDE;

describe("the website API says what the staff API says", () => {
  it("the shop", async () => {
    const [mine, theirs] = await Promise.all([site.fetchWorld(HOST), erp.fetchWorld(HOST)]);
    expect(validateWorld(mine).errors).toEqual([]);
    const world = (/** @type {unknown} */ w) => JSON.parse(JSON.stringify(validateWorld(w).world, (_, v) => v ?? undefined)); // JSON has no undefined, so null and absent are one
    expect(world(mine)).toEqual(world(theirs));
  });

  it("every shelf, in the same order", async () => {
    const [mine, theirs] = await Promise.all([site.listPieces(HOST), erp.listPieces(HOST)]);
    expect(mine).toEqual(theirs);
    expect(mine.length).toBeGreaterThan(20);
    expect(await site.listPieceSlugs(HOST)).toEqual(await erp.listPieceSlugs(HOST));
    const collections = await site.listCollections(HOST);
    expect(collections).toEqual(await erp.listCollections(HOST));
    for (const { slug } of collections) expect(await site.getCollection(HOST, slug), slug).toEqual(await erp.getCollection(HOST, slug));
  });

  it("every piece and its live stock", async () => {
    const slugs = await site.listPieceSlugs(HOST);
    await Promise.all(slugs.map(async (slug) => {
      const [mine, theirs] = await Promise.all([site.getPiece(HOST, slug), erp.getPiece(HOST, slug)]);
      expect(mine, slug).toEqual(theirs);
      expect(forbiddenKeysIn(mine)).toEqual([]);
      const [a, b] = await Promise.all([site.getStock(HOST, slug), erp.getStock(HOST, slug)]);
      expect(a?.variants, slug).toEqual(b?.variants);
    }));
  });

  it("what is hidden, and why", async () => {
    const bySlug = (/** @type {any} */ h) => Object.fromEntries(h.hidden.map((/** @type {any} */ r) => [r.slug, r.reason]));
    expect(bySlug(await site.catalogueHealth?.(HOST))).toEqual(bySlug(await erp.catalogueHealth?.(HOST)));
    expect(await site.getPiece(HOST, "unpublished-tee")).toBeNull();
    expect(await site.getStock(HOST, "unpublished-tee")).toBeNull();
  });
});

describe("a wrong key opens nothing", () => {
  it("bad secret, or another shop's address", async () => {
    const access = JSON.parse(ENV.STORE_CREDENTIALS_MAP)[HOST];
    const as = (/** @type {string} */ host, /** @type {string} */ key) =>
      createStorefrontDriver({ ...ENV, STORE_CREDENTIALS_MAP: JSON.stringify({ [host]: { ...access, key } }) });
    await expect(as(HOST, `${access.key.split(":")[0]}:not-the-right-secret`).fetchWorld(HOST)).rejects.toMatchObject({ status: 401 });
    await expect(as("other.test", access.key).fetchWorld("other.test")).rejects.toMatchObject({ status: 401 });
  });
});
