import { describe, expect, it } from "vitest";

import { contrast, hardToRead, PALETTES, sameColours } from "./colours";

describe("website colours", () => {
  it("offers only sets that can be read", () => {
    for (const { name, colours } of PALETTES) {
      expect(hardToRead(colours), name).toEqual([]);
      expect(contrast(colours.stone, colours.ground), `${name}, words on the button`).toBeGreaterThan(4.5);
    }
  });

  it("says which colour is hard to read", () => {
    const { colours } = PALETTES[0];
    expect(hardToRead({ ...colours, ink: "#999999" })).toEqual(["The text is too close to the background."]);
    expect(hardToRead({ ...colours, stone: colours.ground })).toEqual(["The button is too close to the background."]);
  });

  it("knows a set whatever the case of its letters", () => {
    const { colours } = PALETTES[0];
    expect(sameColours(colours, { ...colours, ink: colours.ink.toUpperCase() })).toBe(true);
    expect(sameColours(colours, PALETTES[1].colours)).toBe(false);
  });
});
