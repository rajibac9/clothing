// One rail per kind of garment (ADR 0023), read from the piece's name.
import { describe, expect, it } from "vitest";
import { DEPARTMENTS, departmentOf } from "../../src/sections/rack/departments.js";
import { SHAPES, garmentShape } from "../../src/lib/garment-kind.js";

describe("departments", () => {
  it.each([
    ["Satin bomber", "jackets"], ["Trucker denim jacket", "jackets"], ["Leather biker jacket", "jackets"], ["Short puffer", "jackets"],
    ["Loopback hoodie", "hoodies"], ["Crewneck sweatshirt", "hoodies"], ["Chunky knit sweater", "hoodies"],
    ["Boxy tee", "tees"], ["Piqué polo", "tees"], ["Graphic T-shirt", "tees"],
    ["Light oxford shirt", "shirts"], ["Dhaka overshirt", "shirts"], ["Ruffle blouse", "shirts"],
    ["Straight jeans", "trousers"], ["Utility cargo pants", "trousers"], ["Chino shorts", "trousers"], ["Wide-leg trousers", "trousers"],
    ["Two-piece suit", "tailoring"], ["Camel overcoat", "tailoring"], ["Unstructured blazer", "tailoring"],
    ["Tiered maxi dress", "dresses"], ["Velvet jumpsuit", "dresses"], ["Terry playsuit", "dresses"], ["Pleated midi skirt", "dresses"], ["Pastel lehenga", "dresses"],
    ["Velour tracksuit", "sets"], ["Training set", "sets"],
    ["Dhaka kurta set", "kurtas"], ["Wedding sherwani", "kurtas"], ["Silk sari", "drapes"], ["Pashmina shawl", "drapes"],
  ])("%s hangs with the %s", (name, id) => expect(departmentOf(name).id).toBe(id));

  it.each([
    ["Rani pink", { category: "Kurtis & Coord Sets" }, "kurtas"], ["Midnight", { category: "Jackets & Blazers" }, "jackets"],
    ["No. 7", { category: "Tshirts & Polos" }, "tees"], ["Everest", { category: "Mens Bottoms" }, "trousers"],
    ["City", { category: "Footwear" }, "accessories"], ["Satin bomber", { category: "Kids Wear" }, "jackets"],
    ["Rani pink", { kind: "skirt", category: "Kurtis & Coord Sets" }, "dresses"], ["Dhaka set", { kind: "hoodie" }, "hoodies"],
  ])("%s with %j hangs with the %s", (name, more, id) => expect(departmentOf(name, more).id).toBe(id));

  it.each([
    ["Leather belt", "accessories"], ["Canvas tote bag", "accessories"], ["Suede boots", "accessories"], ["Printed kurti", "kurtas"],
    ["Boot-cut jeans", "trousers"], ["Belted dress", "dresses"], ["Cap-sleeve tee", "tees"],
  ])("%s hangs with the %s", (name, id) => expect(departmentOf(name).id).toBe(id));

  it("every kind has exactly one rail, so nothing in a catalogue is left out", () => {
    for (const shape of SHAPES) expect(DEPARTMENTS.filter((d) => d.shapes.includes(shape)), shape).toHaveLength(1);
    expect(departmentOf("Something unheard of").id).toBe("shirts");
  });

  it("a tracksuit is not a suit", () => {
    expect(garmentShape("Velour tracksuit")).toBe("jacket");
    expect(garmentShape("Two-piece suit")).toBe("blazer");
  });
});
