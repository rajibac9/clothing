/**
 * The engine's one shared state (law 6: UI talks to scenes only through
 * this store and the router). A tiny external store, usable with React's
 * useSyncExternalStore or plain subscribe().
 *
 * - progress: 0–1 through the pinned block on screen
 * - beat / block / station: what is on screen (ids from the story manifest)
 * - tier: "t0" baked plates (the only tier until a 3D chunk ships, M5+)
 * - reduced: prefers-reduced-motion
 * - picked: the piece just put in the bag, "slug#n" (n makes each one news); its garment answers
 * - shop / sky: from the pre-paint clock script (html[data-shop|data-sky])
 */

/**
 * @typedef {{
 *   progress: number, beat: string | null, block: string | null, station: string | null,
 *   tier: "t0" | "t1" | "t2", reduced: boolean, picked: string | null,
 *   shop: "open" | "closed" | null, sky: "predawn" | "day" | "evening" | "night" | null,
 * }} EngineState
 */

/** @type {EngineState} */
const INITIAL = Object.freeze({
  progress: 0,
  beat: null,
  block: null,
  station: null,
  tier: "t0",
  reduced: false,
  picked: null,
  shop: null,
  sky: null,
});

/** @type {EngineState} */
let state = INITIAL;
/** @type {Set<() => void>} */
const listeners = new Set();

/**
 * Current state (a stable object until something changes).
 * @returns {EngineState}
 */
export function getEngineState() {
  return state;
}

/**
 * Server snapshot: nothing is on screen during SSR.
 * @returns {EngineState}
 */
export function getServerEngineState() {
  return INITIAL;
}

/**
 * Merge a patch; listeners run only if a value changed.
 * @param {Partial<EngineState>} patch
 */
export function setEngineState(patch) {
  const keys = /** @type {(keyof EngineState)[]} */ (Object.keys(patch));
  if (keys.every((k) => state[k] === patch[k])) return;
  state = { ...state, ...patch };
  for (const fn of listeners) fn();
}

/**
 * Listen for changes.
 * @param {() => void} fn
 * @returns {() => void} unsubscribe
 */
export function subscribeEngine(fn) {
  listeners.add(fn);
  return () => listeners.delete(fn);
}

/** Back to the initial state (tests, route changes). */
export function resetEngine() {
  state = INITIAL;
  for (const fn of listeners) fn();
}
