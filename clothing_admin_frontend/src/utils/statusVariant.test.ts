import { describe, expect, it } from "vitest";

import { statusLabel, statusVariant } from "./statusVariant";

describe("statusVariant", () => {
  it("maps known lifecycle statuses to their semantic badge color", () => {
    expect(statusVariant("draft")).toBe("neutral");
    expect(statusVariant("pending")).toBe("warning");
    expect(statusVariant("completed")).toBe("success");
    expect(statusVariant("cancelled")).toBe("danger");
    expect(statusVariant("approved")).toBe("info");
  });

  it("is case-insensitive", () => {
    expect(statusVariant("COMPLETED")).toBe("success");
  });

  it("falls back to neutral for an unrecognized or missing status", () => {
    expect(statusVariant("some_future_status")).toBe("neutral");
    expect(statusVariant(null)).toBe("neutral");
    expect(statusVariant(undefined)).toBe("neutral");
  });
});

describe("statusLabel", () => {
  it("writes a snake_case status as a sentence", () => {
    expect(statusLabel("pending_approval")).toBe("Pending approval");
  });

  it("returns a dash for a missing status", () => {
    expect(statusLabel(null)).toBe("-");
  });
});
