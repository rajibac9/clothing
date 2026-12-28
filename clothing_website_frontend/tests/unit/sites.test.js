import { describe, expect, it } from "vitest";
import { knownHosts } from "@/lib/sites.js";

describe("knownHosts", () => {
  it("serves the fixture worlds in fixtures mode (the default)", () => {
    expect([...knownHosts({})].sort()).toEqual(["kalo-dhaago.test", "tana-bana.test"]);
  });

  it("reads STORE_HOSTS in erp mode", () => {
    expect([...knownHosts({ BACKEND_MODE: "erp", STORE_HOSTS: " KaloDhaago.com.np, kalodhaago.np ,," })]).toEqual([
      "kalodhaago.com.np",
      "kalodhaago.np",
    ]);
    expect(knownHosts({ BACKEND_MODE: "erp" }).size).toBe(0);
  });

  it("reads STORE_CREDENTIALS_MAP keys in storefront mode, and fails closed on bad JSON", () => {
    expect([...knownHosts({ BACKEND_MODE: "storefront", STORE_CREDENTIALS_MAP: '{"A.com.np":"k"}' })]).toEqual(["a.com.np"]);
    expect(knownHosts({ BACKEND_MODE: "storefront", STORE_CREDENTIALS_MAP: "{nope" }).size).toBe(0);
  });

  it("serves nothing for an unknown mode", () => {
    expect(knownHosts({ BACKEND_MODE: "mystery" }).size).toBe(0);
  });
});
