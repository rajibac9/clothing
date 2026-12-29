import { describe, expect, it, vi } from "vitest";

vi.mock("server-only", () => ({}));
const { createStorefrontDriver } = await import("@/lib/backend/storefront/index.js");
const { mediaTenant, readStores } = await import("@/lib/backend/storefront/stores.js");
const { forbiddenKeysIn } = await import("@/lib/contracts.js");

const A = { key: "key_aa:secret-of-shop-a-0001", tenant: "0b0a3f52-6a43-4d0e-9a55-0a4c6f7f7c11" };
const B = { key: "key_bb:secret-of-shop-b-0001", tenant: "7c1e55aa-1111-4d0e-9a55-0a4c6f7f7c22" };
const ENV = { DJANGO_API_BASE_URL: "http://erp.test/api/v1", STORE_CREDENTIALS_MAP: JSON.stringify({ "a.test": A, "b.test": B }) };

/** @param {(url: URL, init: any) => { status?: number, data?: unknown, errors?: unknown, message?: string } | Error} answer */
function setup(answer) {
  /** @type {{ url: URL, init: any }[]} */
  const calls = [];
  const fetchImpl = async (/** @type {URL} */ url, /** @type {any} */ init) => {
    calls.push({ url, init });
    const a = answer(url, init);
    if (a instanceof Error) throw a;
    const status = a.status ?? 200;
    return Response.json(status < 400 ? { success: true, message: "", data: a.data } : { success: false, message: a.message ?? "no", errors: a.errors }, { status });
  };
  return { calls, driver: createStorefrontDriver(ENV, { fetch: /** @type {any} */ (fetchImpl) }) };
}

const PIECE = { id: "1", slug: "tee", name: "Tee", kind: "tee", price: "100.00", variants: [{ id: "v", sku: "S", price: "100.00", status: "in_stock", available: 5, cost_price: "40" }], cost_price: "40", surprise: 1 };

describe("storefront driver", () => {
  it("each store calls with its own key and name; an unknown one is never asked for", async () => {
    const { calls, driver } = setup(() => ({ data: { host: "x" } }));
    await driver.fetchWorld("a.test");
    await driver.fetchWorld("b.test");
    expect(await driver.fetchWorld("evil.test")).toBeNull();
    expect(calls.map((c) => [c.url.href, c.init.headers.Authorization, c.init.headers["X-Store-Domain"]])).toEqual([
      ["http://erp.test/api/v1/storefront/world/", `StoreKey ${A.key}`, "a.test"],
      ["http://erp.test/api/v1/storefront/world/", `StoreKey ${B.key}`, "b.test"],
    ]);
  });

  it("only fields the contract names get through; an unknown kind is no kind", async () => {
    const { driver } = setup(() => ({ data: PIECE }));
    const p = await driver.getPiece("a.test", "tee");
    expect(forbiddenKeysIn(p)).toEqual([]);
    expect(p).not.toHaveProperty("surprise");
    expect(p).toMatchObject({ kind: "tee", cutout: null, variants: [{ id: "v", available: 5 }] });
    const odd = setup(() => ({ data: { ...PIECE, kind: "spaceship" } })).driver;
    expect((await odd.getPiece("a.test", "tee"))?.kind).toBeNull();
  });

  it("a bag asks for all its stock in one call, and asks again next time", async () => {
    const { calls, driver } = setup((url) => ({
      data: Object.fromEntries((url.searchParams.get("piece") ?? "").split(",").filter((s) => s !== "gone").map((s) => [s, { asOf: "", variants: { [s]: { available: 1, status: "low_stock", price: "1.00", on_hand: 9 } } }])),
    }));
    const [one, two, gone] = await Promise.all(["one", "two", "gone"].map((s) => driver.getStock("a.test", s)));
    expect(calls).toHaveLength(1);
    expect(one?.variants).toEqual({ one: { available: 1, status: "low_stock", price: "1.00" } });
    expect(two?.variants).toHaveProperty("two");
    expect(gone).toBeNull();
    await driver.getStock("a.test", "one");
    expect(calls).toHaveLength(2);
  });

  it("two stores asking at the same moment never share an answer", async () => {
    const { calls, driver } = setup(() => ({ data: {} }));
    await Promise.all([driver.getStock("a.test", "one"), driver.getStock("b.test", "one")]);
    expect(calls.map((c) => c.init.headers["X-Store-Domain"]).sort()).toEqual(["a.test", "b.test"]);
  });

  it("backend down: pages keep the last good answer, stock and checkout say so", async () => {
    let down = false;
    const { driver } = setup(() => (down ? new Error("ECONNREFUSED") : { data: PIECE }));
    const quiet = vi.spyOn(console, "warn").mockImplementation(() => {});
    await driver.getPiece("a.test", "tee");
    down = true;
    expect((await driver.getPiece("a.test", "tee"))?.name).toBe("Tee");
    await expect(driver.getPiece("b.test", "tee")).rejects.toThrow("no answer"); // another store's page is not a substitute
    await expect(driver.getStock("a.test", "tee")).rejects.toThrow("no answer");
    await expect(driver.checkout?.quote("a.test", { lines: [], branch: "" })).rejects.toThrow("no answer");
    quiet.mockRestore();
  });

  it("a dropped connection is asked again once, but an order is never sent twice by itself", async () => {
    let drops = 1;
    const { calls, driver } = setup(() => (drops-- > 0 ? new Error("ECONNRESET") : { data: PIECE }));
    expect((await driver.getPiece("a.test", "tee"))?.name).toBe("Tee");
    expect(calls).toHaveLength(2);
    drops = 1;
    await expect(driver.checkout?.place("a.test", {})).rejects.toThrow("no answer");
    expect(calls).toHaveLength(3);
  });

  it("a piece taken off the site is gone, even if the backend fails right after", async () => {
    let status = 200;
    const { driver } = setup(() => (status === 200 ? { data: PIECE } : { status }));
    await driver.getPiece("a.test", "tee");
    status = 404;
    expect(await driver.getPiece("a.test", "tee")).toBeNull();
    status = 503;
    await expect(driver.getPiece("a.test", "tee")).rejects.toThrow();
  });

  it("a refused key is an error, not an old page", async () => {
    let status = 200;
    const { driver } = setup(() => (status === 200 ? { data: PIECE } : { status }));
    await driver.getPiece("a.test", "tee");
    status = 401;
    await expect(driver.getPiece("a.test", "tee")).rejects.toMatchObject({ status: 401 });
  });

  it("a refusal keeps its code, and the shopper's address goes along with a code request", async () => {
    const { calls, driver } = setup(() => ({ status: 429, message: "Wait a minute.", errors: { detail: "Wait a minute.", code: "too_many_codes" } }));
    await expect(driver.checkout?.sendCode("a.test", { email: "x@example.com" }, "203.0.113.9")).rejects.toMatchObject({ status: 429, code: "too_many_codes", message: "Wait a minute." });
    expect(calls[0].init).toMatchObject({ method: "POST", headers: { "X-Shopper-IP": "203.0.113.9" } });
  });
});

describe("stores of a deployment", () => {
  it("names what is wrong without repeating a secret", () => {
    const { stores, problems } = readStores({ STORE_CREDENTIALS_MAP: JSON.stringify({ "ok.test": A, "x.test": { key: "hunter2", tenant: A.tenant }, "y.test": { key: A.key } }) });
    expect([...stores.keys()]).toEqual(["ok.test"]);
    expect(problems).toHaveLength(2);
    expect(problems.join()).not.toMatch(/hunter2|secret-of/);
    expect(() => createStorefrontDriver({ DJANGO_API_BASE_URL: "http://x", STORE_CREDENTIALS_MAP: "{}" })).toThrow("no usable store");
  });

  it("the image resizer may read files of the tenants served here, and no others", () => {
    const { stores } = readStores(ENV);
    expect(mediaTenant(stores, ["tenant", B.tenant, "a.webp"])).toBe(B.tenant);
    expect(mediaTenant(stores, ["tenant", "someone-else", "a.webp"])).toBeUndefined();
    expect(mediaTenant(stores, ["a.webp"])).toBeUndefined();
  });
});
