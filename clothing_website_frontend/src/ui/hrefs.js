/**
 * Outbound links built from owner data (phone numbers, addresses).
 */

import { googleDirections } from "@/lib/maps.js";
import { normaliseWhatsAppNumber } from "@/lib/whatsapp.js";

/**
 * tel: link for any Nepali number (landline or mobile); digits and + only.
 * @param {string | null | undefined} phone
 * @returns {string | null}
 */
export function telHref(phone) {
  if (!phone) return null;
  const digits = phone.replace(/[^\d+]/g, "");
  return digits.length >= 7 ? `tel:${digits}` : null;
}

/**
 * Viber chat link. Viber has no reliable prefilled-text link to a number,
 * so this only opens the chat.
 * @param {string | null | undefined} phone
 * @returns {string | null}
 */
export function viberHref(phone) {
  const number = normaliseWhatsAppNumber(phone);
  return number ? `viber://chat?number=%2B${number}` : null;
}

/**
 * Directions to a shop: to its map pin, else to its public address. The branch's own
 * name is left out: Google may not know it, the street it does.
 * @param {import("@/worlds/schema.js").Location} loc
 * @returns {string}
 */
export function directionsHref(loc) {
  if (loc.mapUrl) return loc.mapUrl;
  return googleDirections([loc.street, loc.city, "Nepal"].filter(Boolean).join(", "));
}
