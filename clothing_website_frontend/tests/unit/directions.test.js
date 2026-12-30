import { describe, expect, it } from "vitest";
import { directionsHref } from "@/ui/hrefs.js";

const shop = /** @type {any} */ ({ code: "JHM", name: "Jhamsikhel shop", street: "Jhamsikhel Road", city: "Lalitpur", mapUrl: null });

describe("directions to a shop", () => {
  it("open Google Maps, on its street, when the shop has no pin", () => {
    const url = new URL(directionsHref(shop));
    expect(url.origin + url.pathname).toBe("https://www.google.com/maps/dir/");
    expect(url.searchParams.get("api")).toBe("1");
    expect(url.searchParams.get("destination")).toBe("Jhamsikhel Road, Lalitpur, Nepal");
  });

  it("go to the shop's own pin when it has one", () => {
    const pin = "https://www.google.com/maps/dir/?api=1&destination=27.6789,85.3123";
    expect(directionsHref({ ...shop, mapUrl: pin })).toBe(pin);
  });
});
