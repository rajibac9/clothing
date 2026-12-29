import { describe, expect, it } from "vitest";
import { formatAmount, formatNPR } from "@/lib/npr.js";
import { bagMessage, normaliseWhatsAppNumber, pieceMessage, waLink } from "@/lib/whatsapp.js";

describe("npr", () => {
  it.each([
    ["4850.00", "NPR 4,850"],
    ["4850", "NPR 4,850"],
    ["4850.5", "NPR 4,850.50"],
    ["125000.00", "NPR 1,25,000"],
    ["0.00", "NPR 0"],
    ["0004850.00", "NPR 4,850"],
    ["12500000", "NPR 1,25,00,000"],
    ["99999999999999999999.99", "NPR 9,99,99,99,99,99,99,99,99,999.99"],
  ])("%s → %s", (input, expected) => {
    expect(formatNPR(input)).toBe(expected);
  });

  it("uses Latin digits only", () => {
    expect(formatAmount("123456")).toMatch(/^[0-9,]+$/);
  });

  it.each([["4,850"], ["4850.555"], ["abc"], [""], [4850]])("rejects %s", (bad) => {
    expect(() => formatAmount(/** @type {any} */ (bad))).toThrow(TypeError);
  });
});

describe("whatsapp", () => {
  it.each([
    ["+977 981-2345678", "9779812345678"],
    ["9812345678", "9779812345678"],
    ["009779812345678", "9779812345678"],
    ["01-4412345", null],
    ["12345", null],
  ])("normalises %s → %s", (input, expected) => {
    expect(normaliseWhatsAppNumber(input)).toBe(expected);
  });

  it("builds an encoded wa.me link, or null for a bad number", () => {
    expect(waLink("9812345678", "a b&c")).toBe("https://wa.me/9779812345678?text=a%20b%26c");
    expect(waLink("nope", "x")).toBeNull();
  });

  const line = { name: "Boxy tee", size: "M", colour: "Kalo", price: "2450.00", url: "https://closetnepal.com.np/piece/boxy-tee" };

  it("writes a per-piece message with the size", () => {
    expect(pieceMessage({ brand: "Closet Nepal", line })).toBe(
      "Namaste Closet Nepal, I'd like to order:\nBoxy tee · Kalo · size M · NPR 2,450\nhttps://closetnepal.com.np/piece/boxy-tee",
    );
  });

  it("writes a bag message without a client-side total", () => {
    const text = bagMessage({ brand: "Closet Nepal", lines: [line, { ...line, size: "L", price: "3100.00" }] });
    expect(text).toContain("these 2 pieces");
    expect(text).toContain("size L · NPR 3,100");
    expect(text).not.toMatch(/5,550|total:/i);
  });

  it("carries what the shop types into its sales order: codes, area, name and address, reference", () => {
    const text = bagMessage({
      brand: "Closet Nepal", reference: "W-7K3QD", lines: [{ ...line, sku: "KD-TEE-BLK-M" }],
      delivery: { label: "Kathmandu Valley", fee: "100.00", eta: "1–2 days" },
    });
    expect(text).toBe(
      [
        "Namaste Closet Nepal, I'd like to order this piece:",
        "1. Boxy tee · Kalo · size M · NPR 2,450",
        "   Code KD-TEE-BLK-M",
        "   https://closetnepal.com.np/piece/boxy-tee",
        "",
        "Deliver to: Kathmandu Valley (NPR 100, 1–2 days)",
        "Name:",
        "Address and landmark:",
        "Order reference: W-7K3QD",
        "",
        "Please confirm the total and delivery.",
      ].join("\n"),
    );
    expect(pieceMessage({ brand: "Closet Nepal", line: { ...line, sku: "KD-TEE-BLK-M" } })).toContain("\nCode KD-TEE-BLK-M\n");
  });
});
