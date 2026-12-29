import { describe, expect, it, vi } from "vitest";
import { fixturesDriver } from "@/lib/backend/fixtures/index.js";
import { DEMO_CODE } from "@/lib/backend/fixtures/checkout.js";
import { sellsOnSite } from "@/lib/delivery.js";
import { FIXTURE_WORLDS } from "@/worlds/index.js";

vi.mock("server-only", () => ({}));

const HOST = "kalo-dhaago.test";
const shop = /** @type {import("@/lib/contracts.js").Checkout} */ (fixturesDriver.checkout);
const LINES = [{ variant_id: "kd-v-001-s", quantity: 2 }]; // Boxy tee, NPR 2,450
const quote = (/** @type {Partial<{ lines: typeof LINES, branch: string }>} */ changes = {}) => shop.quote(HOST, { lines: LINES, branch: "SATDOBATO", ...changes });
const FAR = { branch: "SARANGKOT", area: "Toripani", municipality: "Pokhara", tole: "Hill road", landmark: "View tower" };

/** @param {Record<string, unknown>} [changes] */
async function order(changes = {}) {
  const proof = await shop.verifyCode(HOST, { email: "a@b.test", code: DEMO_CODE });
  return {
    idempotency_key: crypto.randomUUID(), email_proof: proof?.emailProof, name: "Sita", phone: "981-234 5678", payment_method: "cod",
    address: { branch: "SATDOBATO", area: "Satdobato", municipality: "Lalitpur", tole: "House 4", landmark: "Patan Dhoka" }, lines: LINES, expected_total: "5000.00", ...changes,
  };
}

describe("buying in a demo shop", () => {
  it("adds up like the real one: delivery on top, VAT inside", async () => {
    expect(await quote()).toMatchObject({ subtotal: "4900.00", total: "5000.00", vatIncluded: "563.72", canOrder: true, problem: null });
    expect(await quote({ branch: "" })).toMatchObject({ total: null, canOrder: false, problem: "choose_area" });
    expect(await quote({ lines: [{ variant_id: "kd-v-001-m", quantity: 1 }] })).toMatchObject({ problem: "check_lines", lines: [{ problem: "out_of_stock" }] });
    expect(await quote({ lines: [{ variant_id: "nope", quantity: 1 }] })).toMatchObject({ problem: "check_lines", lines: [{ problem: "unavailable" }] });
  });

  it("every area can be ordered to: cash at the door, or paid before it is sent", async () => {
    const ways = async (/** @type {string} */ branch) => (await quote({ branch }))?.paymentMethods.filter((m) => m.available).map((m) => m.code);
    expect(await ways("SATDOBATO")).toEqual(["cod"]);
    expect(await ways("SARANGKOT")).toEqual(["advance"]);
    expect(await shop.place(HOST, await order({ address: FAR, payment_method: "advance", expected_total: "5120.00" }))).toMatchObject({ paymentMethod: "advance", paid: false });
    await expect(shop.place(HOST, await order({ address: FAR, expected_total: "5120.00" }))).rejects.toMatchObject({ code: "payment_unavailable" });
  });

  it("sent twice is one order, and only its own shop can open it", async () => {
    const body = await order();
    const first = await shop.place(HOST, body);
    expect(await shop.place(HOST, body)).toEqual(first);
    expect(await shop.order(HOST, String(first?.id))).toEqual(first);
    expect(await shop.order("tana-bana.test", String(first?.id))).toBeNull();
    expect(JSON.stringify(first)).not.toMatch(/Sita|981|Patan|a@b/);
  });

  it("lists the courier's areas with what this shop charges there", async () => {
    const mine = await shop.areas(HOST);
    const fees = (/** @type {typeof mine} */ rows, /** @type {string} */ name) => new Set(rows?.find((d) => d.name === name)?.branches.map((b) => b.fee));
    expect(mine).toHaveLength(76);
    expect(fees(mine, "Kathmandu")).toEqual(new Set(["100.00", "150.00"])); // by area, never under the shop's own fee
    expect(fees(await shop.areas("tana-bana.test"), "Kathmandu")).toEqual(new Set(["150.00"])); // one fee
    expect(mine?.every((d) => d.at && d.branches.every((b) => b.areas.length && b.areas.every((a) => a[0])))).toBe(true);
    expect((await quote({ branch: "SARANGKOT" }))?.delivery).toMatchObject({ fee: "220.00", cod: false });
  });

  it("refuses what the real one refuses", async () => {
    await expect(shop.place(HOST, await order({ address: { ...FAR, area: "Thamel" } }))).rejects.toMatchObject({ status: 400, errors: { area: [expect.stringContaining("from the list")] } });
    await expect(shop.verifyCode(HOST, { email: "a@b.test", code: "000000" })).rejects.toMatchObject({ code: "bad_code" });
    await expect(shop.place(HOST, await order({ phone: "12345" }))).rejects.toMatchObject({ status: 400, errors: { phone: [expect.stringContaining("Nepali mobile")] } });
    await expect(shop.place(HOST, await order({ expected_total: "1.00" }))).rejects.toMatchObject({ status: 409, code: "total_changed" });
    await expect(shop.place(HOST, await order({ email_proof: "x" }))).rejects.toMatchObject({ code: "email_not_verified" });
  });
});

it("a shop that is closed, or says no delivery area, does not sell on the site", () => {
  const world = /** @type {import("@/worlds/schema.js").World} */ (FIXTURE_WORLDS[HOST]);
  expect(sellsOnSite(world)).toBe(true);
  expect(sellsOnSite({ ...world, commerce: { ...world.commerce, enabled: false } })).toBe(false);
  expect(sellsOnSite({ ...world, delivery: undefined })).toBe(false);
});
