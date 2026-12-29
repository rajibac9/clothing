import { describe, expect, it } from "vitest";

import type { CashParcel } from "@/types/cash";
import { paisa, rupees } from "@/utils/money";
import { expected, named, problemOf, sums, toLines } from "./statement";

const parcel = (changes: Partial<CashParcel> = {}) =>
  ({ id: "a", courier_order_id: "PND-20711", reference: "KALO-000004", cash_due: "4620.00", fee_expected: "100.00", state: "delivered", ...changes }) as CashParcel;

describe("a courier's statement", () => {
  it("reads rupees exactly, and refuses what is not an amount", () => {
    expect([paisa("4,620"), paisa("0.1"), paisa("100.0000"), paisa("10.005"), paisa("-5"), paisa("")]).toEqual([462000, 10, 10000, null, null, null]);
    expect([rupees(462000), rupees(5), rupees(-10050)]).toEqual(["4620.00", "0.05", "-100.50"]);
  });

  it("starts as if they paid all of it, and asks about the rest when they did not", () => {
    const line = expected(parcel());
    expect(problemOf(parcel(), line)).toBeNull();
    expect(problemOf(parcel(), { ...line, received: "4000" })).toBe("Say what happened to the rest.");
    expect(problemOf(parcel(), { ...line, received: "4000", shortfall: "owed" })).toBeNull();
    expect(problemOf(parcel(), { ...line, received: "4621" })).toBe("More than they owe for it.");
    expect(problemOf(parcel(), { ...line, fee: "abc" })).toBe("Enter amounts in rupees.");
  });

  it("finds its parcels in pasted rows by whole number only", () => {
    const other = parcel({ id: "b", courier_order_id: "PND-2071", reference: "KALO-000005" });
    expect(named("1\tpnd-20711\tSita Rai\t4620", [parcel(), other]).map((p) => p.id)).toEqual(["a"]);
    expect(named("KALO-000005, KALO-000004", [parcel(), other]).map((p) => p.id)).toEqual(["a", "b"]);
    expect(named("", [parcel({ courier_order_id: "" })])).toEqual([]);
  });

  it("adds up what they should have paid", () => {
    expect(sums([expected(parcel()), { received: "0", fee: "80.50", shortfall: "" }])).toEqual({ received: "4620.00", fees: "180.50", net: "4439.50" });
    expect(toLines({ a: { received: "4,620", fee: "100", shortfall: "" } })).toEqual([{ shipment: "a", received: "4620.00", fee: "100.00", shortfall: "" }]);
  });
});
