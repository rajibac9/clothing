/**
 * Live stock for the docks on a page. Docks that ask at the same moment (a
 * rail coming into view) share one request; the answer is never kept.
 */

/** @typedef {import("@/lib/contracts.js").StockDTO["variants"]} LiveVariants */

/** Same limit as the route (src/app/api/storefront/stock). */
const MAX_PIECES = 12;
const TIMEOUT_MS = 12_000;

/** @type {Map<string, ((v: LiveVariants | null) => void)[]>} */
let waiting = new Map();
let urgent = false;

async function send() {
  const batch = waiting;
  const high = urgent;
  waiting = new Map();
  urgent = false;
  const slugs = [...batch.keys()];
  for (let i = 0; i < slugs.length; i += MAX_PIECES) {
    const part = slugs.slice(i, i + MAX_PIECES);
    /** @type {Record<string, { variants: LiveVariants }>} */
    let pieces = {};
    const ctrl = new AbortController();
    const timer = setTimeout(() => ctrl.abort(), TIMEOUT_MS);
    try {
      const query = part.map((s) => `piece=${encodeURIComponent(s)}`).join("&");
      const res = await fetch(`/api/storefront/stock?${query}`, { cache: "no-store", signal: ctrl.signal, priority: high ? "high" : "auto" });
      if (res.ok) pieces = (await res.json()).pieces ?? {};
    } catch {
      // offline or slow: the page keeps the stock it was rendered with
    }
    clearTimeout(timer);
    for (const slug of part) batch.get(slug)?.forEach((done) => done(pieces[slug]?.variants ?? null));
  }
}

/**
 * @param {string} slug
 * @param {boolean} [now] ahead of the page's images (the hero, BIBLE §7)
 * @returns {Promise<LiveVariants | null>} null when it could not be loaded
 */
export function liveStock(slug, now = false) {
  return new Promise((resolve) => {
    if (waiting.size === 0) setTimeout(send, 0);
    urgent ||= now;
    waiting.set(slug, [...(waiting.get(slug) ?? []), resolve]);
  });
}
