import { describe, expect, it } from "vitest";
import { codNote, mainZone } from "@/lib/delivery.js";
import { FIXTURE_WORLDS } from "@/worlds/index.js";
import { validateWorld } from "@/worlds/schema.js";
import { todayStatus } from "@/lib/hours.js";

const zone = (/** @type {object} */ over) => ({ code: "v", label: "Kathmandu Valley", short: "Valley", fee: "100.00", eta: "1–2 days", cod: true, ...over });

describe("codNote", () => {
  it("says nothing when no zone offers COD, or no zones exist", () => {
    expect(codNote(undefined)).toBeNull();
    expect(codNote([zone({ cod: false })])).toBeNull();
  });
  it("says COD when every zone has it, and where when only some do", () => {
    expect(codNote([zone({}), zone({ code: "o", cod: true })])).toBe("COD");
    expect(codNote([zone({}), zone({ code: "o", cod: false })])).toBe("COD in Valley");
    expect(codNote([zone({ short: null }), zone({ code: "o", cod: false })])).toBe("COD in Kathmandu Valley");
  });
  it("mainZone is the owner's first zone", () => {
    expect(mainZone([zone({ code: "a" }), zone({ code: "b" })])?.code).toBe("a");
    expect(mainZone([])).toBeNull();
  });
});

/** @param {(w: any) => void} mutate */
function errorsAfter(mutate) {
  const w = structuredClone(/** @type {any} */ (FIXTURE_WORLDS["closet-nepal.test"]));
  mutate(w);
  return validateWorld(w).errors.join("\n");
}

describe("validateWorld: delivery, policy, contact", () => {
  it("requires a return window of at least 7 days", () => {
    expect(errorsAfter((w) => delete w.policy)).toMatch(/policy.returnDays/);
    expect(errorsAfter((w) => (w.policy.returnDays = 3))).toMatch(/≥ 7/);
  });
  it("rejects a zone fee that is not a decimal string, and a bad COD flag", () => {
    expect(errorsAfter((w) => (w.delivery.zones[0].fee = 100))).toMatch(/fee/);
    expect(errorsAfter((w) => (w.delivery.zones[0].cod = "yes"))).toMatch(/cod/);
    expect(errorsAfter((w) => w.delivery.zones.push({ ...w.delivery.zones[0] }))).toMatch(/unique/);
  });
  it("warns (does not fail) without delivery data", () => {
    const w = structuredClone(/** @type {any} */ (FIXTURE_WORLDS["closet-nepal.test"]));
    delete w.delivery;
    const r = validateWorld(w);
    expect(r.ok).toBe(true);
    expect(r.warnings.join("\n")).toMatch(/no delivery fee or COD/);
  });
  it("needs a Viber number when Viber is the order channel", () => {
    expect(errorsAfter((w) => (w.contact.orderChannel = "viber"))).toMatch(/contact.viber is not set/);
    expect(errorsAfter((w) => (w.contact.orderChannel = "sms"))).toMatch(/whatsapp or viber/);
  });
  it("heroPiece must be a slug", () => {
    expect(errorsAfter((w) => (w.heroPiece = "../x"))).toMatch(/heroPiece/);
  });
});

describe("todayStatus", () => {
  const week = /** @type {any} */ ({ sun: [], mon: [], tue: [], wed: [], thu: [], fri: [["10:00", "13:00"], ["14:00", "19:00"]], sat: [] });
  // 2026-12-25 is a Friday. 13:30 NPT = 07:45 UTC.
  it("lunch break: closed, opens later today at 14:00", () => {
    expect(todayStatus(week, new Date("2026-12-25T07:45:00Z"))).toEqual({ open: false, until: null, opensLater: "14:00" });
  });
  it("open: until the end of the current span", () => {
    expect(todayStatus(week, new Date("2026-12-25T04:15:00Z"))).toEqual({ open: true, until: "13:00", opensLater: null });
  });
  it("after closing: no later opening today", () => {
    expect(todayStatus(week, new Date("2026-12-25T14:00:00Z"))).toEqual({ open: false, until: null, opensLater: null });
  });
});
