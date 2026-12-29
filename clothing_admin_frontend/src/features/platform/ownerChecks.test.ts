import { describe, expect, it } from "vitest";

import { looksLikeEmail, meantEmail, phoneRemark } from "./ownerChecks";

describe("what is typed for a new owner", () => {
  it("notices a mistyped mailbox", () => {
    expect(meantEmail("rita@gmial.com")).toBe("rita@gmail.com");
    expect(meantEmail("rita@gmail.co")).toBe("rita@gmail.com");
    expect(meantEmail("Rita@hotmial.com")).toBe("rita@hotmail.com");
  });

  it("leaves real addresses alone", () => {
    for (const email of ["rita@gmail.com", "rita@himal.com.np", "rita@mail.com.np", "rita@ymail.com", "rita@", "rita", ""]) expect(meantEmail(email)).toBeNull();
  });

  it("knows an address from half of one", () => {
    expect(looksLikeEmail("rita@himal.com.np")).toBe(true);
    for (const email of ["rita", "rita@himal", "rita@himal.", "ri ta@himal.com"]) expect(looksLikeEmail(email)).toBe(false);
  });

  it("counts the digits of a Nepali mobile", () => {
    expect(phoneRemark("9841234567")).toBeUndefined();
    expect(phoneRemark("+977 984-1234567")).toBeUndefined();
    expect(phoneRemark("984123456")).toContain("This one has 9");
    expect(phoneRemark("01-4412345")).toBeUndefined();
    expect(phoneRemark("")).toBeUndefined();
  });
});
