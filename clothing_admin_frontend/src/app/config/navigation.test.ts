import { describe, expect, it } from "vitest";

import { activeAddress, NAVIGATION, PLATFORM_NAVIGATION, visibleNavigation } from "./navigation";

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
    const labels = visibleNavigation(may("sales.order.view")).flatMap((s) => [s.label, ...(s.items ?? []).map((i) => i.label)]);
    expect(labels).toEqual(["Dashboard", "Sell", "Website orders", "Orders", "Delivery", "Couriers"]);
  });

  it("never leads from a shop to the platform, or back", () => {
    const addresses = (menu: typeof NAVIGATION) => menu.flatMap((s) => s.items?.map((i) => i.to) ?? [s.to!]);
    expect(addresses(NAVIGATION).filter((to) => !to.startsWith("/app/"))).toEqual([]);
    expect(addresses(PLATFORM_NAVIGATION).filter((to) => !to.startsWith("/platform"))).toEqual([]);
  });

  it.each([
    ["/platform", "/platform"],
    ["/platform/shops/123", "/platform/shops"],
    ["/platform/courier-money", "/platform/courier-money"],
  ])("on the platform, %s lights exactly %s", (path, to) => {
    expect(activeAddress(PLATFORM_NAVIGATION, path)).toBe(to);
  });

  it("names every page once", () => {
    const labels = NAVIGATION.flatMap((s) => s.items?.map((i) => i.label) ?? [s.label]);
    expect(new Set(labels).size).toBe(labels.length);
  });
});
