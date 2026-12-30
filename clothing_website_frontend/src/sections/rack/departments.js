/**
 * One rail per kind of garment (ADR 0023): jackets hang with jackets, hoodies
 * with hoodies. The kind is the owner's own word, else the piece's name, else
 * its category (src/lib/garment-kind.js). Kinds are told apart by the clothes
 * and their name, never by a colour (ADR 0024).
 */

import { garmentShape } from "@/lib/garment-kind.js";

/** @typedef {{ id: string, name: string, shapes: import("@/lib/garment-kind.js").Shape[], stands?: true, wheel?: true, path?: string }} Department
 *   stands = its things can't hang: they stand on the turning table (ADR 0030); wheel = on the big shoe wheel instead (ADR 0031);
 *   path = its word in the address, where that isn't its id (ADR 0043) */

/** In the order the rails follow each other. @type {readonly Department[]} */
export const DEPARTMENTS = Object.freeze([
  { id: "jackets", name: "Jackets", shapes: ["jacket", "trucker", "biker", "puffer"] },
  { id: "hoodies", name: "Hoodies & knits", shapes: ["hoodie", "knit"] },
  { id: "tees", name: "Tees & polos", shapes: ["tee", "polo"] },
  { id: "shirts", name: "Shirts", shapes: ["shirt"] },
  { id: "kurtas", name: "Kurtas", shapes: ["kurta"] },
  { id: "drapes", name: "Saris & shawls", shapes: ["drape"], path: "saris" },
  { id: "trousers", name: "Trousers", shapes: ["trousers", "shorts"] },
  { id: "tailoring", name: "Coats & tailoring", shapes: ["blazer", "coat"], path: "coats" },
  { id: "dresses", name: "Dresses & skirts", shapes: ["dress", "jumpsuit", "skirt"] },
  { id: "sets", name: "Sets", shapes: [] },
  { id: "footwear", name: "Shoes", shapes: ["footwear"], stands: true, wheel: true, path: "shoes" },
  { id: "accessories", name: "Bags & accessories", shapes: ["bag", "accessory"], stands: true, path: "bags" },
]);

/** @param {{ id: string, path?: string }} d */
export const kindPath = (d) => d.path ?? d.id;
/** The kind's own page (ADR 0043). @param {{ id: string, path?: string }} d */
export const kindHref = (d) => `/shop/${kindPath(d)}`;

const SET = /tracksuit|co-?ord|\bset\b/i;

/**
 * @param {string} name piece name
 * @param {{ kind?: string | null, category?: string | null }} [more]
 * @returns {Department}
 */
export function departmentOf(name, more = {}) {
  const shape = garmentShape(name, more);
  const id = !more.kind && SET.test(name) && shape !== "kurta" ? "sets" : null;
  return /** @type {Department} */ (DEPARTMENTS.find((d) => (id ? d.id === id : d.shapes.includes(shape))));
}
