import { describe, expect, it } from "vitest";

import type { Row } from "@/api/services/reports";
import { figureText, pieceWords, sortRows } from "./ReportTable";

describe("a report's rows", () => {
  it("writes a piece's size and color on their own line", () => {
    expect(pieceWords({ product_name: "Boxy tee - Kalo / S" } as Row)).toEqual({ name: "Boxy tee", options: "Kalo / S" });
    expect(pieceWords({ base_product_name: "Boxy tee", color: "Kalo", size: "S" } as Row)).toEqual({ name: "Boxy tee", options: "Kalo / S" });
    expect(pieceWords({ product_name: "Tote" } as Row)).toEqual({ name: "Tote", options: "" });
    expect(pieceWords({ product_name: null } as unknown as Row).name).toBe("A deleted product");
  });

  it("writes each kind of figure in words", () => {
    expect(figureText("money", "123456.5").replace(/\s/, " ")).toBe("Rs 1,23,456.50");
    expect(figureText("percent", 12.345)).toBe("12.3%");
    expect(figureText("days", 1)).toBe("1 day");
    expect(figureText("days", 12.4)).toBe("12 days");
    expect(figureText("count", null)).toBe("-");
  });

  it("sorts numbers as numbers and keeps rows without one last, both ways", () => {
    const rows = [{ n: "9" }, { n: null }, { n: "10" }] as unknown as Row[];
    const column = { key: "n", label: "Sold", kind: "count" as const };
    expect(sortRows(rows, column, true).map((r) => r.n)).toEqual(["10", "9", null]);
    expect(sortRows(rows, column, false).map((r) => r.n)).toEqual(["9", "10", null]);
  });
});
