// What Add to Bag answers, and what the bag may hold.
import { beforeEach, describe, expect, it, vi } from "vitest";
import { addToBag, getBag, setQuantity } from "@/features/bag/store.js";
import { bagMessage } from "@/lib/whatsapp.js";

let full = false;
beforeEach(() => {
  /** @type {Map<string, string>} */
  const kept = new Map();
  full = false;
  vi.stubGlobal("localStorage", {
    getItem: (/** @type {string} */ k) => kept.get(k) ?? null,
    setItem: (/** @type {string} */ k, /** @type {string} */ v) => {
      if (full) throw new DOMException("QuotaExceededError");
      kept.set(k, v);
    },
  });
});

describe("addToBag", () => {
  it("never holds more than the shop has, and says so", () => {
    expect(addToBag("tee", "v1", 2)).toBe("added");
    expect(addToBag("tee", "v1", 2)).toBe("added");
    expect(addToBag("tee", "v1", 2)).toBe("most");
    expect(getBag()).toEqual([{ piece: "tee", variant: "v1", quantity: 2 }]);
  });
  it("stops at five of one thing and twenty lines", () => {
    for (let i = 0; i < 5; i++) expect(addToBag("tee", "v1")).toBe("added");
    expect(addToBag("tee", "v1")).toBe("most");
    for (let i = 0; i < 19; i++) expect(addToBag("tee", `w${i}`)).toBe("added");
    expect(addToBag("tee", "one-more")).toBe("full");
  });
  it("doesn't say Added when the browser refuses to keep it", () => {
    full = true;
    expect(addToBag("tee", "v1")).toBe("blocked");
    expect(getBag()).toEqual([]);
  });
  it("a quantity of zero takes the line out", () => {
    addToBag("tee", "v1");
    setQuantity("v1", 0);
    expect(getBag()).toEqual([]);
  });
});

it("one line reads as one piece", () => {
  const line = { name: "Tee", size: "M", colour: null, price: "100.00", url: "https://a.test/piece/tee" };
  expect(bagMessage({ brand: "K", lines: [line] })).toContain("order this piece:");
});
