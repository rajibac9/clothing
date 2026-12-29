import { describe, expect, it } from "vitest";

import { clothOf, LOOM, UNDYED, weaveOf } from "./weave";

describe("a shop's weave", () => {
  it("is the same every time, whatever the spaces and capitals", () => {
    expect(weaveOf(" Kalo Dhaago ")).toEqual(weaveOf("kalo dhaago"));
    expect(clothOf(" Kalo Dhaago ")).toBe(clothOf("kalo dhaago"));
  });

  it("is a diamond: the same from the left, the right, above and below", () => {
    for (const name of ["Kalo Dhaago", "काठमाडौं कपडा", "x"]) {
      const rows = weaveOf(name);
      expect(rows).toHaveLength(LOOM);
      expect([...rows].reverse()).toEqual(rows);
      for (const row of rows) expect([...row].reverse()).toEqual(row);
    }
  });

  it("tells shops with nearly the same name apart", () => {
    const names = Array.from({ length: 40 }, (_, i) => `Himal ${i}`);
    const looks = new Set(names.map((n) => clothOf(n).ground + JSON.stringify(weaveOf(n))));
    expect(looks.size).toBeGreaterThan(34);
  });

  it("is undyed before there is a name", () => {
    expect(clothOf("  ")).toBe(UNDYED);
  });
});
