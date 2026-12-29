import { describe, expect, it } from "vitest";

import { activeAddress, NAVIGATION, visibleNavigation } from "./navigation";

const may = (...codes: string[]) => ({ can: (c: string) => codes.includes(c), canAny: (cs: string[]) => cs.some((c) => codes.includes(c)) });

describe("the menu", () => {
  it.each([
    ["/app", "/app/dashboard"],
    ["/app/sales/123", "/app/sales"],
    ["/app/sales/returns/new", "/app/sales/returns"],
    ["/app/products/categories", "/app/products/categories"],
    ["/app/inventory/receive", "/app/inventory"],
    ["/app/settings/business", "/app/settings"],
    ["/app/notifications", null],
  ])("%s lights exactly %s", (path, to) => {
    expect(activeAddress(NAVIGATION, path)).toBe(to);
  });

  it("shows nothing a person may not open, and no empty group", () => {
    const labels = visibleNavigation(may("sales.order.view"), false).flatMap((s) => [s.label, ...(s.items ?? []).map((i) => i.label)]);
    expect(labels).toEqual(["Dashboard", "Sell", "Website Orders", "Sales Orders", "Delivery", "Couriers"]);
  });

  it("keeps the other shops for the platform", () => {
    expect(visibleNavigation(may(), false).map((s) => s.label)).not.toContain("All Shops");
    expect(visibleNavigation(may(), true).map((s) => s.label)).toContain("All Shops");
  });

  it("names every page once", () => {
    const labels = NAVIGATION.flatMap((s) => s.items?.map((i) => i.label) ?? [s.label]);
    expect(new Set(labels).size).toBe(labels.length);
  });
});
