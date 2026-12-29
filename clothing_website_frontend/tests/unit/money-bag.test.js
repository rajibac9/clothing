import { beforeEach, describe, expect, it, vi } from "vitest";

vi.mock("server-only", () => ({}));
// api-server uses Next's cache APIs; the bag logic is tested against the fixtures driver directly.
vi.mock("@/lib/api-server.js", async () => {
  const { fixturesDriver } = await import("@/lib/backend/fixtures/index.js");
  return {
    getPiece: (/** @type {string} */ h, /** @type {string} */ s) => fixturesDriver.getPiece(h, s),
    getStock: (/** @type {string} */ h, /** @type {string} */ s) => fixturesDriver.getStock(h, s),
  };
});

const { fromPaisa, lineTotal, sum, toPaisa } = await import("@/lib/money.js");
const { BAG_LIMITS, deliveryFor, parseBag, summariseBag } = await import("@/lib/bag.js");

describe("money", () => {
  it("round-trips decimal strings through integer paisa", () => {
    expect(toPaisa("4850.5")).toBe(485050n);
    expect(fromPaisa(485050n)).toBe("4850.50");
    expect(fromPaisa(-5n)).toBe("-0.05");
  });

  it("adds without float error (0.1 + 0.2)", () => {
    expect(sum(["0.10", "0.20"])).toBe("0.30");
    expect(sum([])).toBe("0.00");
    expect(lineTotal("12400.50", 3)).toBe("37201.50");
  });

  it("rejects non-decimal input", () => {
    for (const bad of ["1,000", "-5", "1.234", "", 5]) expect(() => toPaisa(/** @type {any} */ (bad))).toThrow(TypeError);
  });
});

describe("parseBag", () => {
  it("accepts a clean bag", () => {
    expect(parseBag({ lines: [{ piece: "boxy-tee", variant: "kd-v-001-s", quantity: 2 }] })).toEqual({
      ok: true,
      lines: [{ piece: "boxy-tee", variant: "kd-v-001-s", quantity: 2 }],
      zone: null,
    });
    expect(parseBag({ lines: [{ piece: "a", variant: "b", quantity: 1 }], zone: "valley" })).toMatchObject({ ok: true, zone: "valley" });
  });

  it.each([
    [null, /non-empty/],
    [{ lines: [] }, /non-empty/],
    [{ lines: Array(BAG_LIMITS.lines + 1).fill({ piece: "a", variant: "b", quantity: 1 }) }, /at most/],
    [{ lines: [{ piece: "../x", variant: "v", quantity: 1 }] }, /bad slug/],
    [{ lines: [{ piece: "a", variant: "v v", quantity: 1 }] }, /bad id/],
    [{ lines: [{ piece: "a", variant: "v", quantity: 0 }] }, /quantity/],
    [{ lines: [{ piece: "a", variant: "v", quantity: 1.5 }] }, /quantity/],
    [{ lines: [{ piece: "a", variant: "v", quantity: 1 }], zone: "<b>" }, /zone/],
    [{ lines: [{ piece: "a", variant: "v", quantity: 1 }], zone: 7 }, /zone/],
    [{ lines: [{ piece: "a", variant: "v", quantity: BAG_LIMITS.quantity + 1 }] }, /quantity/],
  ])("rejects %j", (body, error) => {
    const result = parseBag(body);
    expect(result.ok).toBe(false);
    expect(/** @type {any} */ (result).error).toMatch(error);
  });
});

const firstVariant = async (/** @type {string} */ slug) => {
  const { fixturesDriver } = await import("@/lib/backend/fixtures/index.js");
  return (await fixturesDriver.getPiece("closet-nepal.test", slug))?.variants.find((v) => v.status !== "out_of_stock")?.id ?? "";
};

describe("summariseBag", () => {
  beforeEach(() => vi.useRealTimers());

  it("prices from the server, sums exactly, and drops unavailable lines with a reason", async () => {
    const summary = await summariseBag("closet-nepal.test", [
      { piece: "boxy-tee", variant: "kd-v-001-s", quantity: 2 },
      { piece: "dhaka-overshirt", variant: "kd-v-002-rst-l", quantity: 1 },
      { piece: "boxy-tee", variant: "kd-v-001-m", quantity: 1 }, // out of stock
      { piece: "boxy-tee", variant: "nope", quantity: 1 },
    ]);
    expect(summary.lines.map((l) => [l.variant, l.unitPrice, l.lineTotal])).toEqual([
      ["kd-v-001-s", "2450.00", "4900.00"],
      ["kd-v-002-rst-l", "6800.00", "6800.00"],
    ]);
    expect(summary.total).toBe("11700.00");
    expect(summary.unavailable).toEqual([
      { piece: "boxy-tee", variant: "kd-v-001-m", name: "Boxy tee", size: "M", reason: "out_of_stock" },
      { piece: "boxy-tee", variant: "nope", name: "Boxy tee", size: null, reason: "not_found" },
    ]);
  });

  it("adds the owner's own delivery fee, and nothing for an area the shop doesn't have", () => {
    const zones = [{ code: "valley", label: "Kathmandu Valley", fee: "100.00", eta: "1–2 days", cod: true }];
    expect(deliveryFor("3450.50", zones, "valley")).toEqual({
      code: "valley", label: "Kathmandu Valley", fee: "100.00", eta: "1–2 days", cod: true, grandTotal: "3550.50",
    });
    expect(deliveryFor("3450.50", zones, "moon")).toBeNull();
    expect(deliveryFor("3450.50", zones, null)).toBeNull();
    expect(deliveryFor("3450.50", undefined, "valley")).toBeNull();
  });

  it("gives the code the shop's staff look a piece up by, and its photo", async () => {
    const { lines } = await summariseBag("closet-nepal.test", [{ piece: "satin-bomber", variant: (await firstVariant("satin-bomber")), quantity: 1 }]);
    expect(lines[0]).toMatchObject({ sku: expect.stringMatching(/^DEMO-SATIN-BOMBER-/), photo: { src: expect.stringContaining("satin-bomber"), cut: true } });
  });

  it("never sells more than there is, and names the size as a shopper knows it", async () => {
    const summary = await summariseBag("closet-nepal.test", [{ piece: "boxy-tee", variant: "kd-v-001-xl", quantity: 5 }]);
    const [line] = summary.lines;
    expect(line).toMatchObject({ size: "XL", asked: 5, quantity: line.available, most: line.available });
    expect(line.quantity).toBeLessThan(5);
    expect(summary.total).toBe(line.lineTotal);
  });

  it("allows an out-of-stock made-to-order piece", async () => {
    const summary = await summariseBag("tana-bana.test", [{ piece: "chiffon-sari", variant: "tb-v-003-os", quantity: 1 }]);
    expect(summary.total).toBe("12400.50");
    expect(summary.unavailable).toEqual([]);
  });
});
