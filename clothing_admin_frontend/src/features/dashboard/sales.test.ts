import { describe, expect, it } from "vitest";

import { axisSteps } from "@/components/charts/ColumnChart";
import { trendColumns, trendQuery } from "./sales";

const TUESDAY = new Date(2026, 11, 29, 12);

describe("sales over time", () => {
  it("shows a day without a sale as nothing sold, not as a missing day", () => {
    const columns = trendColumns([{ date: "2026-12-27", sales: "3550.50", orders: 1 }], 3, TUESDAY);
    expect(columns.map((c) => [c.key, c.value, c.note])).toEqual([
      ["2026-12-27", 3550.5, "1 order"],
      ["2026-12-28", 0, "0 orders"],
      ["2026-12-29", 0, "0 orders"],
    ]);
  });

  it("asks for weeks over a long time, and says which days each covers", () => {
    expect(trendQuery(90, TUESDAY)).toEqual({ date_from: "2026-10-01", date_to: "2026-12-29", group_by: "week" });
    const columns = trendColumns([{ date: "2026-12-28", sales: "100", orders: 2 }], 90, TUESDAY);
    expect(columns).toHaveLength(14);
    expect(columns[0].name).toBe("Oct 1 to Oct 4");
    expect(columns.at(-1)).toMatchObject({ value: 100, name: "Dec 28 to Dec 29" });
  });

  it.each([
    [0, [0]],
    [21303, [30000, 15000, 0]],
    [100, [100, 50, 0]],
    [0.5, [0.5, 0.25, 0]],
  ])("the axis for %d ends on a round number", (top, steps) => {
    expect(axisSteps(top)).toEqual(steps);
  });
});
