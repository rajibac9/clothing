import { describe, expect, it } from "vitest";
import { FIXTURE_WORLDS } from "@/worlds/index.js";
import { validateWorld } from "@/worlds/schema.js";
import { coverLine, fill } from "@/worlds/copy.js";

/** @param {string} host */
const world = (host) => /** @type {import("@/worlds/schema.js").World} */ (validateWorld(FIXTURE_WORLDS[host]).world);

describe("fill", () => {
  it("fills lower and capitalised placeholders, leaves unknown ones", () => {
    expect(fill("{Street}, {street}, {missing}", { street: "asan tole" })).toBe("Asan tole, asan tole, {missing}");
  });
});

describe("coverLine", () => {
  it("concrete: lowercase street with the founding year", () => {
    expect(coverLine(world("closet-nepal.test"))).toBe("jhamsikhel road, since 2019.");
  });

  it("textile without `since`: street only, never an invented year", () => {
    expect(coverLine(world("tana-bana.test"))).toBe("Asan Tole.");
  });

  it("the owner's own cover line wins", () => {
    const w = { ...world("closet-nepal.test"), coverLine: "Black thread, Jhamsikhel." };
    expect(coverLine(w)).toBe("Black thread, Jhamsikhel.");
  });
});
