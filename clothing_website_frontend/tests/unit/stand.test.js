// The standing cut-outs (ADR 0030): one frame, one floor, clear edges, a credit each.
import { existsSync, readFileSync, statSync } from "node:fs";
import sharp from "sharp";
import { describe, expect, it } from "vitest";
import { garmentShape, stands } from "@/lib/garment-kind.js";
import { isOneSize, sizeWords } from "@/lib/whatsapp.js";

const credits = JSON.parse(readFileSync("public/assets/samples/CREDITS.json", "utf8"));
const rows = Object.entries(credits.files).filter(([k]) => k.startsWith("stand/"));

describe("standing cut-outs", () => {
  it("there are 15", () => expect(rows).toHaveLength(15));

  it.each(rows)("%s: on the table's line, centred, light, credited", async (_, c) => {
    expect(existsSync(`public${c.small}`)).toBe(true);
    expect(statSync(`public${c.shadow}`).size).toBeLessThan(2_000);
    expect([c.w, c.h]).toEqual([1200, 1200]);
    expect(statSync(`public${c.file}`).size).toBeLessThan(260_000);
    expect(c.author && c.licence && c.source && c.page).toBeTruthy();
    const { data } = await sharp(`public${c.file}`).ensureAlpha().extractChannel(3).raw().toBuffer({ resolveWithObject: true });
    let [x0, x1, y1] = [1200, 0, 0];
    for (let i = 0; i < data.length; i++) {
      if (data[i] <= 128) continue;
      x0 = Math.min(x0, i % 1200);
      x1 = Math.max(x1, i % 1200);
      y1 = Math.floor(i / 1200);
    }
    expect(Math.abs(y1 - 1104), "it touches the table").toBeLessThanOrEqual(4);
    expect(Math.abs((x0 + x1) / 2 - 600), "centred").toBeLessThanOrEqual(4);
    expect(x0).toBeGreaterThan(20);
    expect(x1).toBeLessThan(1180);
  });
});

describe("what can't hang", () => {
  it.each([
    ["Monk strap shoes", "footwear"], ["Royal high-top", "footwear"], ["Trail runner", "footwear"], ["Fade runner", "footwear"], ["Road runner", "footwear"], ["Night runner", "footwear"],
    ["Gym trainers", "footwear"], ["Football boots", "footwear"], ["Running shoes", "footwear"], ["Hi-tops", "footwear"], ["Track cleats", "footwear"], ["Leather sandals", "footwear"], ["Leather sandals for men", "footwear"], ["House slippers", "footwear"],
    ["Dhaka chappal", "footwear"], ["Kolhapuri", "footwear"], ["Bridal juttis", "footwear"], ["Tooled leather bag", "bag"], ["Leather belt", "accessory"],
    ["Dhaka topi", "accessory"], ["Panama hat", "accessory"],
  ])("%s stands (%s)", (name, shape) => {
    expect(garmentShape(name)).toBe(shape);
    expect(stands({ name })).toBe(true);
  });

  it.each(["Leather biker jacket", "Cap sleeve dress", "Bootcut jeans", "Belted coat", "Hooded sweatshirt", "Pashmina shawl", "Flat front trousers", "Boot-leg trousers", "Joggers", "Track pants", "Runner stripe joggers", "Football jersey", "Gym tee"])("%s hangs", (name) => {
    expect(stands({ name })).toBe(false);
  });

  it("the owner's word and then the category decide a name that says nothing", () => {
    expect(stands({ name: "Himal 2", category: "Footwear" })).toBe(true);
    expect(stands({ name: "Himal 2", category: "Fashion Accessories" })).toBe(true);
    expect(stands({ name: "Himal 2", category: "Fashion Accessories", kind: "drape" })).toBe(false);
    expect(stands({ name: "Himal 2" })).toBe(false);
  });
});

it("a one-size thing never reads “size One size”", () => {
  expect(["One size", "one_size", "Free size", "Onesize"].map(isOneSize)).toEqual([true, true, true, true]);
  expect(["M", "41", "", null].map(isOneSize)).toEqual([false, false, false, false]);
  expect([sizeWords("One size"), sizeWords("41")]).toEqual(["one size", "size 41"]);
});
