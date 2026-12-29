import { describe, expect, it } from "vitest";

import type { POSProductLookup } from "@/types/pos";
import { groupStyles, plainQuantity, scanned } from "./styles";

const piece = (over: Partial<POSProductLookup>): POSProductLookup => ({
  product_id: "shirt", variant_id: "s", product_name: "Shirt", display_name: "Shirt - S", options: "S", sku: "SH-S", barcode: "111",
  unit_price: "1500.0000", unit_code: null, is_active: true, on_hand_quantity: "3", available_quantity: "2.0000", image_url: null, ...over,
});

describe("the tiles at the counter", () => {
  it("shows one tile for a style, with all its sizes", () => {
    const [shirt, shawl] = groupStyles([
      piece({}),
      piece({ variant_id: "m", sku: "SH-M", unit_price: "1700.0000", available_quantity: "5" }),
      piece({ product_id: "shawl", variant_id: null, product_name: "Shawl" }),
    ]);
    expect(shirt).toMatchObject({ left: 7, from: 1500, to: 1700 });
    expect(shirt.pieces).toHaveLength(2);
    expect(shawl.name).toBe("Shawl");
  });

  it("does not count a piece that is switched off, or less than nothing", () => {
    expect(groupStyles([piece({ is_active: false }), piece({ available_quantity: "-2" })])[0].left).toBe(0);
  });
});

describe("a scan", () => {
  const two = [piece({}), piece({ variant_id: "m", sku: "SH-M", barcode: "1112" })];
  it("takes the exact barcode or SKU, not the first that looks like it", () => {
    expect(scanned(two, "1112")?.variant_id).toBe("m");
    expect(scanned(two, " sh-m ")?.variant_id).toBe("m");
  });
  it("takes the only match, and never guesses between two", () => {
    expect(scanned([two[0]], "shir")?.variant_id).toBe("s");
    expect(scanned(two, "shir")).toBeNull();
  });
});

it("writes quantities plainly", () => {
  expect(plainQuantity("2.0000")).toBe("2");
  expect(plainQuantity("1.5000")).toBe("1.5");
});
