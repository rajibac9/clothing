/**
 * The bag, in localStorage (`fs:bag:v1`, per store origin). It holds only
 * slugs, variant ids and quantities: names, prices and totals always come
 * from the server (/api/bag/summary), so a tampered bag changes nothing.
 * Client-only; read through useSyncExternalStore.
 */

const KEY = "fs:bag:v1";
/** The bag's order reference, kept beside it. */
const REF_KEY = "fs:bag:ref";
/** Where it should go: the delivery zone's code, for a bag sent on WhatsApp. */
const ZONE_KEY = "fs:bag:zone";
/** The courier's area chosen at checkout, "branch\narea"; kept for next time. */
const AREA_KEY = "fs:bag:area";
const MAX_LINES = 20;
const MAX_QTY = 5;

/** @typedef {{ piece: string, variant: string, quantity: number }} BagItem */

/** @type {Set<() => void>} */
const listeners = new Set();
/** @type {BagItem[]} */
const EMPTY = [];
let cacheRaw = /** @type {string | null} */ (null);
let cache = EMPTY;

/** @returns {BagItem[]} */
export function getBag() {
  let raw = null;
  try {
    raw = localStorage.getItem(KEY);
  } catch {
    return EMPTY;
  }
  if (raw === cacheRaw) return cache;
  cacheRaw = raw;
  try {
    const parsed = JSON.parse(raw ?? "[]");
    cache = Array.isArray(parsed) ? parsed.filter(isItem).slice(0, MAX_LINES) : EMPTY;
  } catch {
    cache = EMPTY;
  }
  return cache;
}

/** Server render and pre-hydration: unknown, so no count is claimed. @returns {null} */
export function getServerBag() {
  return null;
}

/**
 * @param {() => void} listener
 * @returns {() => void}
 */
export function subscribe(listener) {
  listeners.add(listener);
  const onStorage = (/** @type {StorageEvent} */ e) => (e.key === KEY || e.key === ZONE_KEY || e.key === AREA_KEY) && listener();
  window.addEventListener("storage", onStorage);
  return () => {
    listeners.delete(listener);
    window.removeEventListener("storage", onStorage);
  };
}

/**
 * @param {BagItem[]} items
 * @returns {boolean} false when this browser won't keep it (private mode, full storage)
 */
function save(items) {
  try {
    localStorage.setItem(KEY, JSON.stringify(items));
    localStorage.setItem(REF_KEY, newReference());
  } catch {
    return false;
  }
  listeners.forEach((l) => l());
  return true;
}

/** Letters and digits nobody mistakes for one another when it is read out. */
const LETTERS = "23456789ABCDEFGHJKMNPQRSTUVWXYZ";
const newReference = () => `W-${[...crypto.getRandomValues(new Uint8Array(5))].map((b) => LETTERS[b % LETTERS.length]).join("")}`;

/**
 * What the shop files this bag under. The same until the bag changes, so a
 * message sent twice is seen to be one order.
 * @returns {string | null}
 */
export function bagReference() {
  try {
    return localStorage.getItem(REF_KEY);
  } catch {
    return null;
  }
}

/** @param {string} key @returns {[() => string | null, (value: string) => void]} */
const kept = (key) => [
  () => {
    try {
      return localStorage.getItem(key);
    } catch {
      return null;
    }
  },
  (value) => {
    try {
      localStorage.setItem(key, value);
    } catch {
      return; // private mode: the bag could not be kept either
    }
    listeners.forEach((l) => l());
  },
];
export const [getZone, setZone] = kept(ZONE_KEY);
export const [getArea, setArea] = kept(AREA_KEY);

/** @typedef {"added" | "most" | "full" | "blocked"} Added */

/**
 * Add one of a variant (merging with an existing line, capped).
 * @param {string} piece
 * @param {string} variant
 * @param {number} [stock] how many the shop has (already capped by the server)
 * @returns {Added} most = the bag already holds as many as it can of this one;
 *   full = no room for another line; blocked = the browser refuses to store it
 */
export function addToBag(piece, variant, stock = MAX_QTY) {
  const most = Math.max(1, Math.min(MAX_QTY, stock));
  const items = getBag();
  const found = items.find((i) => i.variant === variant && i.piece === piece);
  if (found) {
    if (found.quantity >= most) return "most";
    return save(items.map((i) => (i === found ? { ...i, quantity: i.quantity + 1 } : i))) ? "added" : "blocked";
  }
  if (items.length >= MAX_LINES) return "full";
  return save([...items, { piece, variant, quantity: 1 }]) ? "added" : "blocked";
}

/**
 * @param {string} variant
 * @param {number} quantity 0 removes the line.
 */
export function setQuantity(variant, quantity) {
  const q = Math.max(0, Math.min(MAX_QTY, Math.floor(quantity)));
  save(getBag().flatMap((i) => (i.variant !== variant ? [i] : q === 0 ? [] : [{ ...i, quantity: q }])));
}

/** @param {BagItem[]} items */
export function replaceBag(items) {
  save(items.filter(isItem));
}

/** @param {unknown} v @returns {v is BagItem} */
function isItem(v) {
  const i = /** @type {any} */ (v);
  return (
    typeof i?.piece === "string" && typeof i?.variant === "string" &&
    Number.isInteger(i?.quantity) && i.quantity >= 1 && i.quantity <= MAX_QTY
  );
}
