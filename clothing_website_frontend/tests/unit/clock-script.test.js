import { afterEach, describe, expect, it, vi } from "vitest";
import { CLOCK_SCRIPT_MAX_BYTES, clockScript } from "@/lib/clock-script.js";
import { skyAt, todayStatus } from "@/lib/hours.js";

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

/**
 * Run the inline script against a fake document at a given instant.
 * @param {string} source
 * @param {Date} at
 * @returns {Record<string, string | undefined>}
 */
function run(source, at) {
  vi.setSystemTime(at);
  /** @type {Record<string, string>} */
  const dataset = {};
  /** @type {Record<string, string>} */
  const props = {};
  const style = { setProperty: (/** @type {string} */ k, /** @type {string} */ v) => (props[k] = v) };
  new Function("document", source)({ documentElement: { dataset, style } });
  return { ...dataset, until: props["--until"], opensVar: props["--opens"] };
}

afterEach(() => {
  vi.useRealTimers();
});

describe("clockScript", () => {
  it(`stays under ${CLOCK_SCRIPT_MAX_BYTES} bytes for a busy week`, () => {
    const busy = Object.fromEntries(
      Object.keys(WEEK).map((d) => [d, [["09:00", "12:00"], ["13:00", "16:00"], ["17:00", "20:00"]]]),
    );
    const bytes = new TextEncoder().encode(clockScript(/** @type {any} */ (busy))).length;
    expect(bytes).toBeLessThanOrEqual(CLOCK_SCRIPT_MAX_BYTES);
  });

  it("agrees with hours.js every 5 minutes across a week", () => {
    vi.useFakeTimers();
    const source = clockScript(WEEK);
    const start = Date.parse("2026-12-19T18:15:00Z"); // Sun 00:00 NPT
    for (let t = start; t < start + 7 * 24 * 3600_000; t += 5 * 60_000) {
      const at = new Date(t);
      const out = run(source, at);
      const want = todayStatus(WEEK, at);
      expect(out.shop, at.toISOString()).toBe(want.open ? "open" : "closed");
      expect(out.until, at.toISOString()).toBe(want.until ? `"${want.until}"` : undefined);
      expect(out.opensVar, at.toISOString()).toBe(want.opensLater ? `"${want.opensLater}"` : undefined);
      expect("opens" in out, at.toISOString()).toBe(want.opensLater !== null);
      expect(out.sky, at.toISOString()).toBe(skyAt(at));
    }
  });

  it("escapes < so data cannot close the script element", () => {
    const hostile = /** @type {any} */ ({ ...WEEK, sun: [["</script>", "x"]] });
    expect(clockScript(hostile)).not.toContain("</script>");
  });

  it("never throws at runtime on bad data", () => {
    vi.useFakeTimers();
    const out = run(clockScript(/** @type {any} */ ({ sun: "nope" })), new Date("2026-12-20T05:00:00Z"));
    expect(out.shop).toBeUndefined();
  });

  it("treats a festival closure as closed all day, and stays under the limit with the most closures", async () => {
    const { MAX_CLOSURES } = await import("@/lib/hours.js");
    vi.useFakeTimers();
    const source = clockScript(WEEK, ["2026-12-20"]);
    const out = run(source, new Date("2026-12-20T06:15:00Z")); // Sun 12:00 NPT
    expect(out.shop).toBe("closed");
    expect(out.until).toBeUndefined();
    expect(out.opensVar).toBe('"10:00"'); // Monday's opening
    expect(run(source, new Date("2026-12-21T06:15:00Z")).shop).toBe("open");
    const dates = Array.from({ length: MAX_CLOSURES }, (_, i) => `2027-01-${String(i + 1).padStart(2, "0")}`);
    expect(new TextEncoder().encode(clockScript(WEEK, dates)).length).toBeLessThanOrEqual(CLOCK_SCRIPT_MAX_BYTES);
    const busy = Object.fromEntries(Object.keys(WEEK).map((d) => [d, [["09:00", "12:00"], ["13:00", "16:00"], ["17:00", "20:00"]]]));
    expect(new TextEncoder().encode(clockScript(/** @type {any} */ (busy), dates)).length).toBeLessThanOrEqual(CLOCK_SCRIPT_MAX_BYTES);
  });

  it("names tomorrow's opening after closing time, and skips a closed tomorrow", () => {
    vi.useFakeTimers();
    const source = clockScript(WEEK);
    const sun9pm = run(source, new Date("2026-12-20T15:15:00Z"));
    expect(sun9pm.shop).toBe("closed");
    expect(sun9pm.opensVar).toBe('"10:00"');
    const fri9pm = run(source, new Date("2026-12-25T15:15:00Z")); // Saturday is closed
    expect("opens" in fri9pm).toBe(false);
    const midnightShop = clockScript(/** @type {any} */ ({ ...WEEK, mon: [["00:00", "06:00"]] }));
    expect(run(midnightShop, new Date("2026-12-20T15:15:00Z")).opensVar).toBe('"00:00"');
  });
});
