import { describe, expect, it } from "vitest";
import { isOpenAt, kathmanduClock, nextOpening, skyAt, toMinutes, validateWeeklyHours } from "@/lib/hours.js";

/** @type {import("@/lib/hours.js").WeeklyHours} */
const WEEK = {
  sun: [["10:00", "19:30"]],
  mon: [["10:00", "19:30"]],
  tue: [["10:00", "19:30"]],
  wed: [["10:00", "19:30"]],
  thu: [["10:00", "19:30"]],
  fri: [["10:00", "13:00"], ["14:00", "19:30"]],
  sat: [],
};

describe("kathmanduClock", () => {
  it("applies the 05:45 offset", () => {
    // 2026-12-20 is a Sunday.
    expect(kathmanduClock(new Date("2026-12-20T04:14:59Z"))).toEqual({ day: "sun", minute: 599 });
    expect(kathmanduClock(new Date("2026-12-20T04:15:00Z"))).toEqual({ day: "sun", minute: 600 });
  });

  it("rolls the day over at Kathmandu midnight, not UTC midnight", () => {
    expect(kathmanduClock(new Date("2026-12-19T18:14:00Z")).day).toBe("sat");
    expect(kathmanduClock(new Date("2026-12-19T18:15:00Z"))).toEqual({ day: "sun", minute: 0 });
  });
});

describe("isOpenAt", () => {
  it("opens at exactly 10:00 NPT", () => {
    expect(isOpenAt(WEEK, new Date("2026-12-20T04:14:59Z"))).toBe(false);
    expect(isOpenAt(WEEK, new Date("2026-12-20T04:15:00Z"))).toBe(true);
  });

  it("closes at 19:30 NPT (close is exclusive)", () => {
    expect(isOpenAt(WEEK, new Date("2026-12-20T13:44:00Z"))).toBe(true);
    expect(isOpenAt(WEEK, new Date("2026-12-20T13:45:00Z"))).toBe(false);
  });

  it("honours split days and closed days", () => {
    expect(isOpenAt(WEEK, new Date("2026-12-25T07:45:00Z"))).toBe(false); // Fri 13:30
    expect(isOpenAt(WEEK, new Date("2026-12-26T06:00:00Z"))).toBe(false); // Sat
  });
});

describe("nextOpening", () => {
  it("finds today's later opening", () => {
    expect(nextOpening(WEEK, new Date("2026-12-20T02:00:00Z"))).toEqual({ day: "sun", time: "10:00", today: true });
  });

  it("skips the closed Saturday", () => {
    expect(nextOpening(WEEK, new Date("2026-12-26T06:00:00Z"))).toEqual({ day: "sun", time: "10:00", today: false });
  });

  it("returns null for a shop that never opens", () => {
    const never = /** @type {import("@/lib/hours.js").WeeklyHours} */ ({ sun: [], mon: [], tue: [], wed: [], thu: [], fri: [], sat: [] });
    expect(nextOpening(never, new Date())).toBeNull();
  });
});

describe("skyAt", () => {
  it.each([
    ["2026-12-19T23:14:00Z", "night"], // 04:59
    ["2026-12-19T23:15:00Z", "predawn"], // 05:00
    ["2026-12-20T00:30:00Z", "day"], // 06:15
    ["2026-12-20T11:30:00Z", "evening"], // 17:15
    ["2026-12-20T12:45:00Z", "night"], // 18:30
  ])("%s → %s", (iso, sky) => {
    expect(skyAt(new Date(iso))).toBe(sky);
  });
});

describe("validateWeeklyHours", () => {
  it("accepts a valid week", () => {
    expect(validateWeeklyHours(WEEK)).toEqual([]);
  });

  it("reports missing days, bad times, reversed spans and unknown keys", () => {
    const errors = validateWeeklyHours({ ...WEEK, sat: undefined, mon: [["25:00", "19:00"]], tue: [["19:00", "10:00"]], holiday: [] });
    expect(errors).toEqual(expect.arrayContaining([
      'unknown day "holiday"',
      "sat: missing (use [] for closed)",
      'mon[0]: must be ["HH:MM","HH:MM"]',
      "tue[0]: close must be after open (overnight spans are not supported)",
    ]));
  });

  it("rejects non-objects", () => {
    expect(validateWeeklyHours(null)).toHaveLength(1);
    expect(() => toMinutes("9:00")).toThrow(TypeError);
  });
});

describe("week summary, typical times, closures", async () => {
  it("after closing, the next opening is tomorrow's first", async () => {
    const { todayStatus: status } = await import("@/lib/hours.js");
    // Sun 21:00 NPT → Mon opens 10:00; Thu 21:00 → Fri 10:00 (first of two spans); Fri 21:00 → Sat closed → null
    expect(status(WEEK, new Date("2026-12-20T15:15:00Z")).opensLater).toBe("10:00");
    expect(status(WEEK, new Date("2026-12-24T15:15:00Z")).opensLater).toBe("10:00");
    expect(status(WEEK, new Date("2026-12-25T15:15:00Z")).opensLater).toBeNull();
  });

  const { summariseWeek, typicalTime, todayStatus, validateClosures, kathmanduDate, MAX_CLOSURES } = await import("@/lib/hours.js");

  it("groups consecutive days with the same hours", () => {
    expect(summariseWeek(WEEK)).toBe("Sun–Thu 10:00–19:30 · Fri 10:00–13:00, 14:00–19:30 · Sat closed");
    const plain = { ...WEEK, fri: [["10:00", "19:30"]] };
    expect(summariseWeek(/** @type {any} */ (plain))).toBe("Sun–Fri 10:00–19:30 · Sat closed");
  });

  it("finds the opening and closing time most days share", () => {
    expect(typicalTime(WEEK, "open")).toBe("10:00");
    expect(typicalTime(WEEK, "close")).toBe("19:30");
    const never = Object.fromEntries(Object.keys(WEEK).map((d) => [d, []]));
    expect(typicalTime(/** @type {any} */ (never), "close")).toBeNull();
  });

  it("a festival closure shuts the whole Kathmandu day", () => {
    const sundayNoon = new Date("2026-12-20T06:15:00Z"); // Sun 12:00 NPT
    expect(kathmanduDate(sundayNoon)).toBe("2026-12-20");
    expect(todayStatus(WEEK, sundayNoon).open).toBe(true);
    // closed today; the status line points at tomorrow's opening
    expect(todayStatus(WEEK, sundayNoon, ["2026-12-20"])).toEqual({ open: false, until: null, opensLater: "10:00" });
    expect(todayStatus(WEEK, sundayNoon, ["2026-12-20", "2026-12-21"]).opensLater).toBeNull();
    // 23:00 UTC on the 19th is already the 20th in Kathmandu
    expect(kathmanduDate(new Date("2026-12-19T23:00:00Z"))).toBe("2026-12-20");
  });

  it("validates closures", () => {
    expect(validateClosures([{ date: "2026-10-21", label: "Dashain" }])).toEqual([]);
    expect(validateClosures("x")).toHaveLength(1);
    expect(validateClosures([{ date: "2026-13-01", label: "x" }])[0]).toMatch(/date/);
    expect(validateClosures([{ date: "2026-10-21", label: "" }])[0]).toMatch(/label/);
    expect(validateClosures([{ date: "2026-10-21", label: "a" }, { date: "2026-10-21", label: "b" }])[0]).toMatch(/duplicate/);
    const many = Array.from({ length: MAX_CLOSURES + 1 }, (_, i) => ({ date: `2026-11-${String(i + 1).padStart(2, "0")}`, label: "x" }));
    expect(validateClosures(many)[0]).toMatch(/at most/);
  });
});
