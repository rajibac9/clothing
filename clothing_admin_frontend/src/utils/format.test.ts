import { describe, expect, it } from "vitest";

import { formatDate, formatMoney, formatNumber, initials } from "./format";

describe("formatMoney", () => {
  it("formats a decimal-safe string value with the given currency", () => {
    expect(formatMoney("1999.5", "USD")).toContain("1,999.50");
  });

  it("never re-derives the amount -- it only renders what the backend sent", () => {
    // 0.1 + 0.2 style float issues never enter here: the input is
    // always a string/number the server already computed.
    expect(formatMoney("125500.00", "NPR")).toContain("1,25,500.00");
  });

  it("falls back gracefully for a non-numeric value instead of throwing", () => {
    expect(formatMoney("not-a-number", "NPR")).toBe("-");
  });
});

describe("formatNumber", () => {
  it("formats a numeric string with thousands separators", () => {
    expect(formatNumber("12345")).toBe("12,345");
  });
});

describe("formatDate", () => {
  it("returns a dash for a null/undefined date rather than throwing", () => {
    expect(formatDate(null)).toBe("-");
    expect(formatDate(undefined)).toBe("-");
  });
});

describe("initials", () => {
  it("takes the first letter of up to the first two words", () => {
    expect(initials("Rajib Karki")).toBe("RK");
    expect(initials("Rajib")).toBe("R");
  });
});
