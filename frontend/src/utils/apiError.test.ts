import { describe, expect, it } from "vitest";

import { ApiError } from "@/api/client";
import { fieldErrorsFrom, friendlyErrorMessage } from "./apiError";

describe("friendlyErrorMessage", () => {
  it("prefers the backend's own message when present", () => {
    const err = new ApiError("You do not have permission to do that.", 403);
    expect(friendlyErrorMessage(err)).toBe("You do not have permission to do that.");
  });

  it("falls back to a professional status message when the backend gave none", () => {
    const err = new ApiError("", 500);
    expect(friendlyErrorMessage(err)).toMatch(/went wrong/i);
  });

  it("never surfaces a raw non-ApiError stack trace as a status code", () => {
    expect(friendlyErrorMessage(new Error("boom"))).toBe("boom");
    expect(friendlyErrorMessage("not an error at all")).toMatch(/went wrong/i);
  });
});

describe("fieldErrorsFrom", () => {
  it("flattens the backend's {field: [messages]} map to {field: message}", () => {
    const err = new ApiError("Validation failed", 422, { email: ["This field is required."] });
    expect(fieldErrorsFrom(err)).toEqual({ email: "This field is required." });
  });

  it("returns an empty object when there are no field errors", () => {
    expect(fieldErrorsFrom(new ApiError("Server error", 500))).toEqual({});
    expect(fieldErrorsFrom(new Error("not an api error"))).toEqual({});
  });
});
