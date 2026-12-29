/** `metadata.storefront` of a product: what the website adds to the product form. */

export interface WebsiteNotes {
  shown: boolean;
  nameNe: string;
  kind: string;
  note: string;
  care: string;
}

/** The shapes the website knows (its src/lib/garment-kind.js). */
export const KINDS = [
  ["tee", "T-shirt or top"], ["shirt", "Shirt or blouse"], ["polo", "Polo"], ["hoodie", "Hoodie"], ["knit", "Sweater or knit"],
  ["jacket", "Jacket"], ["biker", "Leather jacket"], ["trucker", "Denim jacket"], ["puffer", "Puffer jacket"], ["blazer", "Blazer or suit"],
  ["coat", "Coat"], ["kurta", "Kurta"], ["dress", "Dress"], ["jumpsuit", "Jumpsuit"], ["skirt", "Skirt or lehenga"], ["trousers", "Trousers or jeans"],
  ["shorts", "Shorts"], ["drape", "Sari, shawl or scarf"], ["footwear", "Shoes"], ["bag", "Bag"], ["accessory", "Hat, belt or accessory"],
].map(([value, label]) => ({ value, label }));

const storefrontOf = (metadata: Record<string, unknown>) => (metadata?.storefront && typeof metadata.storefront === "object" ? (metadata.storefront as Record<string, unknown>) : {});
const text = (v: unknown) => (typeof v === "string" ? v : "");

export function readWebsiteNotes(metadata: Record<string, unknown>): WebsiteNotes {
  const s = storefrontOf(metadata);
  return { shown: s.published === true && s.approved === true, nameNe: text(s.name_ne), kind: text(s.kind), note: text(s.plinth_note), care: text(s.care_note) };
}

/** Everything else kept in the product's metadata stays as it is. */
export function writeWebsiteNotes(metadata: Record<string, unknown>, notes: WebsiteNotes): Record<string, unknown> {
  return {
    ...metadata,
    storefront: {
      ...storefrontOf(metadata),
      published: notes.shown,
      approved: notes.shown,
      name_ne: notes.nameNe.trim() || null,
      kind: notes.kind || null,
      plinth_note: notes.note.trim() || null,
      care_note: notes.care.trim() || null,
    },
  };
}
