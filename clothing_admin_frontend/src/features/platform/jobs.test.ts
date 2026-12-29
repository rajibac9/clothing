import { expect, it } from "vitest";

import { jobsOf } from "./jobs";

const NOTHING = { orders_waiting: [], parcels_unsure: [], shops_to_pay: [], quiet_sites: [], owners_away: [] };
const shop = { shop: "s1", shop_name: "Kalo Dhaago" };

it("says nothing when no shop needs help", () => {
  expect(jobsOf(NOTHING)).toEqual([]);
});

it("counts orders, not shops, and leads to where it is done", () => {
  const since = new Date().toISOString();
  const jobs = jobsOf({
    ...NOTHING,
    orders_waiting: [{ ...shop, count: 2, since }, { shop: "s2", shop_name: "Himal", count: 1, since }],
    shops_to_pay: [{ ...shop, amount: "4520.00", since }],
    quiet_sites: [{ ...shop, domain: "kalo.test", since: null }],
  });
  expect(jobs.map((j) => [j.key, j.n])).toEqual([["late", 3], ["pay", 1], ["quiet", 1]]);
  expect(jobs[0].shops[0].to).toBe("/platform/shops/s1");
  expect(jobs[1].shops[0].to).toBe("/platform/courier-money");
  expect(jobs[2].shops[0].note).toContain("never connected");
});
