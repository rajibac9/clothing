import { describe, expect, it } from "vitest";

import { ApiError } from "@/api/client";
import type { WebsiteSettings } from "@/types/website";
import { changesOf, errorLines, tabOfError, toDraft, zoneCode } from "./websiteDraft";

const empty: WebsiteSettings = {
  archetype: null, story: null, tokens: null, brand_name_ne: null, since: null, colophon: null, hero_piece: null, contact: null,
  delivery: null, payments: null, policy: null, locations: null, hours: null, closures: null, commerce: null, legal: null,
  branches: [], warehouses: [], pieces: [], hidden: [], problems: [], districts: [], fonepay_ready: false,
};
const filled: WebsiteSettings = { ...empty, ...toDraft(empty), contact: { whatsapp: "9841234567", order_channel: "whatsapp" } };

describe("website settings draft", () => {
  it("sends the look and the return days for a new shop, and none of the empty boxes", () => {
    expect(Object.keys(changesOf(toDraft(empty), empty)).sort()).toEqual(["archetype", "policy", "story", "tokens"]);
  });

  it("sends only the section that changed", () => {
    expect(changesOf(toDraft(filled), filled)).toEqual({});
    const paying = { ...filled, payments: { online: true, advance: "none" as const } };
    expect(changesOf({ ...toDraft(paying), payments: { online: false, advance: "none" } }, paying)).toEqual({ payments: { online: false, advance: "none" } });
    expect(changesOf({ ...toDraft(filled), story: "a-gallery" }, filled)).toEqual({ story: "a-gallery" });
  });

  it("gives every delivery area its own code", () => {
    expect(zoneCode("Kathmandu Valley", [])).toBe("kathmandu-valley");
    expect(zoneCode("Kathmandu Valley", ["kathmandu-valley"])).toBe("kathmandu-valley-2");
    expect(zoneCode("काठमाडौं", [])).toBe("area");
  });

  it("turns nested backend errors into sentences", () => {
    const error = new ApiError("Validation failed", 400, { contact: { whatsapp: ["Enter a number."] }, delivery: { zones: [{}, { fee: ["Enter a fee."] }] } } as never);
    expect(errorLines(error)).toEqual(["Whatsapp: Enter a number.", "Fee: Enter a fee."]);
    expect(errorLines(new Error("offline"))).toEqual([]);
    expect(tabOfError(error)).toBe("contact");
    expect(tabOfError(new Error("offline"))).toBeUndefined();
  });
});
