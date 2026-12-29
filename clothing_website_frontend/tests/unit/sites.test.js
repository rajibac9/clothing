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
    const store = { key: "key_ab12:0123456789abcdef", tenant: "0b0a3f52-6a43-4d0e-9a55-0a4c6f7f7c11" };
    const map = JSON.stringify({ "A.com.np": store, "half.com.np": { key: store.key } });
    expect([...knownHosts({ BACKEND_MODE: "storefront", STORE_CREDENTIALS_MAP: map })]).toEqual(["a.com.np"]);
    expect(knownHosts({ BACKEND_MODE: "storefront", STORE_CREDENTIALS_MAP: "{nope" }).size).toBe(0);
  });

  it("serves nothing for an unknown mode", () => {
    expect(knownHosts({ BACKEND_MODE: "mystery" }).size).toBe(0);
  });
});
