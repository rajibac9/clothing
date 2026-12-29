import { describe, expect, it } from "vitest";

import type { ShopCourier } from "@/types/shipping";

import { readiness } from "./readiness";

const owner = { email: "rita@himal.test", name: "Rita", phone: "", last_login: null, has_password: false };
const courier = { courier: "pickndrop", name: "Pick & Drop", is_active: true, pickup_address: "" } as ShopCourier;
const site = { domain: "himal.test", is_active: true, last_seen_at: null };
const left = (shop: Parameters<typeof readiness>[0]) => readiness(shop).filter((s) => !s.done).map((s) => s.key);

describe("what a shop misses before it can sell", () => {
  it("is everything, the day it is added", () => {
    expect(left({ owners: [owner], products: 0, couriers: [], sites: [] })).toEqual(["owner", "products", "courier", "website"]);
  });

  it("is not settled by half of a step", () => {
    const shop = { owners: [owner], products: 3, couriers: [courier], sites: [site] };
    expect(left(shop)).toEqual(["owner", "courier", "website"]);
    expect(readiness(shop)[2].note).toContain("nobody said where");
  });

  it("is nothing once each is really done", () => {
    const shop = {
      owners: [owner, { ...owner, has_password: true }],
      products: 1,
      couriers: [{ ...courier, pickup_address: "Lakeside" }],
      sites: [{ ...site, last_seen_at: "2026-12-29T00:00:00Z" }],
    };
    expect(left(shop)).toEqual([]);
  });

  it("does not count what is switched off", () => {
    expect(left({ owners: [], products: 1, couriers: [{ ...courier, is_active: false, pickup_address: "Lakeside" }], sites: [{ ...site, is_active: false, last_seen_at: "2026-12-29T00:00:00Z" }] })).toEqual(["owner", "courier", "website"]);
  });
});
