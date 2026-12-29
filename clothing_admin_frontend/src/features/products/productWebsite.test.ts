import { expect, it } from "vitest";

import { readWebsiteNotes, writeWebsiteNotes } from "./productWebsite";

it("keeps everything else stored on the product when the website notes change", () => {
  const metadata = { supplier_ref: "A-7", storefront: { published: false, fabric_scale: 2 } };
  const saved = writeWebsiteNotes(metadata, { ...readWebsiteNotes(metadata), shown: true, nameNe: " कुर्ता " });
  expect(saved.supplier_ref).toBe("A-7");
  expect(saved.storefront).toMatchObject({ fabric_scale: 2, published: true, approved: true, name_ne: "कुर्ता", kind: null });
  expect(readWebsiteNotes(saved)).toMatchObject({ shown: true, nameNe: "कुर्ता" });
});

it("reads a product that was never on the website", () => {
  expect(readWebsiteNotes({})).toEqual({ shown: false, nameNe: "", kind: "", note: "", care: "" });
});
