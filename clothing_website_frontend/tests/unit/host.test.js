import { describe, expect, it } from "vitest";
import { hostOptions, resolveHost } from "@/lib/host.js";

describe("resolveHost", () => {
  it.each([
    ["ClosetNepal.com.np", { kind: "site", host: "closetnepal.com.np" }],
    ["closetnepal.com.np:443", { kind: "site", host: "closetnepal.com.np" }],
    ["closetnepal.com.np.", { kind: "site", host: "closetnepal.com.np" }],
    ["www.closetnepal.com.np", { kind: "redirect", host: "closetnepal.com.np" }],
    ["evil.com/../x", { kind: "invalid" }],
    ["-bad.com", { kind: "invalid" }],
    ["", { kind: "invalid" }],
    [null, { kind: "invalid" }],
  ])("%s", (header, expected) => {
    expect(resolveHost(header, undefined)).toEqual(expected);
  });

  it("maps localhost to the dev override only when it is a valid hostname", () => {
    expect(resolveHost("localhost:3000", "closet-nepal.test")).toEqual({ kind: "site", host: "closet-nepal.test" });
    expect(resolveHost("127.0.0.1:3000", "closet-nepal.test")).toEqual({ kind: "site", host: "closet-nepal.test" });
    expect(resolveHost("[::1]:3000", "tana-bana.test")).toEqual({ kind: "site", host: "tana-bana.test" });
    expect(resolveHost("localhost:3000", undefined)).toEqual({ kind: "invalid" });
    expect(resolveHost("localhost:3000", "../etc")).toEqual({ kind: "invalid" });
  });

  it("maps private LAN addresses to the dev override only with DEV_LAN=1 (phone check P1)", () => {
    const lan = hostOptions({ DEV_LAN: "1" });
    const STORE = { kind: "site", host: "closet-nepal.test" };
    for (const ip of ["192.168.1.20:3000", "10.0.0.7", "172.16.4.2:3001", "172.31.255.1"]) {
      expect(resolveHost(ip, "closet-nepal.test", lan)).toEqual({ kind: "site", host: "closet-nepal.test" });
      expect(resolveHost(ip, "closet-nepal.test", hostOptions({}))).not.toEqual(STORE); // off by default
    }
    expect(hostOptions({ DEV_LAN: "true" }).lan).toBe(false); // only the literal "1"
    // public addresses never get the override, even with DEV_LAN=1 (they stay unknown stores: 404)
    for (const ip of ["8.8.8.8", "172.32.0.1", "192.169.0.1", "11.0.0.1"]) {
      expect(resolveHost(ip, "closet-nepal.test", lan)).toEqual({ kind: "site", host: ip.replace(/:\d+$/, "") });
    }
    expect(resolveHost("192.168.1.20", undefined, lan)).toEqual({ kind: "invalid" }); // no override, no store
  });
});
