import { describe, expect, it } from "vitest";

import { flattenRecentActivity, type RecentActivityFeed } from "./reports";

/**
 * Regression test for the real, already-shipped bug this normalizer
 * fixed: the Dashboard's "Recent Activity" widget called `.map()` on
 * what GET /reports/dashboard/recent-activity/ actually returns -- a
 * dict of five separately-shaped lists, not a flat array -- which threw
 * the moment the endpoint returned real data.
 */
describe("flattenRecentActivity", () => {
  const feed: RecentActivityFeed = {
    recent_sales: [{ public_id: "s1", order_number: "SO-001", total_amount: "150.00", created_at: "2026-01-01T10:00:00Z" }],
    recent_returns: [{ public_id: "r1", return_number: "RET-001", total_refund_amount: "20.00", completed_at: "2026-01-03T10:00:00Z" }],
    recent_purchases: [{ public_id: "p1", po_number: "PO-001", total_amount: "500.00", created_at: "2026-01-02T10:00:00Z" }],
    recent_payments: [],
    recent_expenses: [],
  };

  it("merges every source list into one array, never dropping a category", () => {
    const items = flattenRecentActivity(feed);
    expect(items).toHaveLength(3);
    expect(items.map((i) => i.type).sort()).toEqual(["purchase", "return", "sale"]);
  });

  it("sorts the merged feed by actual timestamp, most recent first -- never by source-list order", () => {
    const items = flattenRecentActivity(feed);
    // completed_at (Jan 3) > created_at (Jan 2) > created_at (Jan 1),
    // even though `recent_sales` is listed first in the feed itself.
    expect(items.map((i) => i.type)).toEqual(["return", "purchase", "sale"]);
  });

  it("uses each source model's own field names untouched -- never recalculates an amount", () => {
    const [sale] = flattenRecentActivity(feed).filter((i) => i.type === "sale");
    expect(sale.amount).toBe("150.00");
    expect(sale.description).toContain("SO-001");
  });

  it("respects the limit and never returns more than asked for", () => {
    const items = flattenRecentActivity(feed, 2);
    expect(items).toHaveLength(2);
  });

  it("handles an entirely empty feed without throwing", () => {
    const empty: RecentActivityFeed = { recent_sales: [], recent_returns: [], recent_purchases: [], recent_payments: [], recent_expenses: [] };
    expect(flattenRecentActivity(empty)).toEqual([]);
  });
});
