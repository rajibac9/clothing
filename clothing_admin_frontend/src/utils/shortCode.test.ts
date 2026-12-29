import { describe, expect, it } from "vitest";

import { shortCode } from "./shortCode";

describe("shortCode", () => {
  it("is made from the name", () => {
    expect(shortCode("Shop floor & till")).toBe("SHOP-FLOOR-TILL");
  });
  it("is never empty, also for a Nepali name", () => {
    expect(shortCode("बिक्री")).toMatch(/^C-[A-Z0-9]+$/);
  });
});
