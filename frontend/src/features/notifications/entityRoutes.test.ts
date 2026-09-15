import { describe, expect, it } from "vitest";

import { entityRoute } from "./entityRoutes";

describe("entityRoute", () => {
  it("maps every entity type apps.notifications.signals actually sets to a real route", () => {
    expect(entityRoute({ type: "SALES_ORDER", id: "abc" })).toBe("/app/sales/abc");
    expect(entityRoute({ type: "PURCHASE_ORDER", id: "abc" })).toBe("/app/purchases/abc");
    expect(entityRoute({ type: "GOODS_RECEIPT", id: "abc" })).toBe("/app/purchases/receipts/abc");
    expect(entityRoute({ type: "SALES_RETURN", id: "abc" })).toBe("/app/sales/returns/abc");
    expect(entityRoute({ type: "EXPENSE", id: "abc" })).toBe("/app/expenses/abc");
    expect(entityRoute({ type: "INVENTORY_BALANCE", id: "abc" })).toBe("/app/inventory");
  });

  it("returns null (never a guessed URL) for an entity type with no dedicated detail page", () => {
    expect(entityRoute({ type: "PAYMENT_TRANSACTION", id: "abc" })).toBeNull();
    expect(entityRoute({ type: "USER", id: "abc" })).toBeNull();
  });

  it("returns null when the notification carries no entity at all", () => {
    expect(entityRoute(null)).toBeNull();
  });
});
